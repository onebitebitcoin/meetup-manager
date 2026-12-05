import logging
from datetime import timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from meetups.views.helpers import APIResponse

from ..auth import IsHost, IsMember, IsOpenOrHost
from ..models import LiteConfig, Meetup, MeetupRequest, Rsvp
from ..notify import send_telegram
from ..serializers import meetup_card, my_statuses, seminar_card
from ..services import (
    JOINED_STATUSES,
    KST,
    meetups_with_counts,
    requests_with_votes,
    seminars_with_last_message,
    today_start_kst,
)
from .base import ApiError, LiteView, clean_text, get_or_404

logger = logging.getLogger(__name__)

MIN_YEAR = 2000
MAX_YEAR = 2100
MEETUP_END_GRACE = timedelta(hours=12)
DESCRIPTION_MAX = 1000
AUDIENCE_MAX = 100
JOIN_GUIDE_MAX = 1000
CHAT_URL_MAX = 300
RSVP_NOTICE_LABELS = {Rsvp.Status.GOING: '참석', Rsvp.Status.MAYBE: '미정', Rsvp.Status.NO: '불참'}


def ensure_not_cancelled(meetup):
    if meetup.cancelled_at is not None:
        raise ApiError('취소된 모임이에요')


def card_for(meetup_id, member):
    meetup = meetups_with_counts().get(pk=meetup_id)
    return meetup_card(meetup, my_statuses(member, [meetup_id]).get(meetup_id))


def parse_starts_at(value):
    if not isinstance(value, str):
        raise ApiError('시작 시각을 입력해 주세요')
    try:
        parsed = parse_datetime(value.strip())
    except ValueError:
        parsed = None
    if parsed is None:
        raise ApiError('시작 시각 형식이 올바르지 않아요')
    if not MIN_YEAR <= parsed.year <= MAX_YEAR:
        raise ApiError('시작 시각의 연도가 올바르지 않아요')
    if timezone.is_naive(parsed):
        parsed = parsed.replace(tzinfo=KST)
    try:
        in_range = MIN_YEAR <= parsed.astimezone(KST).year <= MAX_YEAR
    except OverflowError:
        in_range = False
    if not in_range:
        raise ApiError('시작 시각의 연도가 올바르지 않아요')
    return parsed


def parse_capacity(value):
    if isinstance(value, bool):
        raise ApiError('정원은 2~500명 사이로 입력해 주세요')
    try:
        capacity = int(value)
    except (TypeError, ValueError):
        raise ApiError('정원은 2~500명 사이로 입력해 주세요') from None
    if not 2 <= capacity <= 500:
        raise ApiError('정원은 2~500명 사이로 입력해 주세요')
    return capacity


# 모임 목록과 상세는 이름 없이도 볼 수 있다. 이름은 신청할 때 받는다.
class HomeView(LiteView):
    permission_classes = []

    def get(self, request):
        member = self.member
        meetups = list(meetups_with_counts().filter(starts_at__gte=today_start_kst()).order_by('starts_at', 'id'))
        mine = my_statuses(member, [m.id for m in meetups])
        my_seminar = seminars_with_last_message().filter(member=member).first() if member else None
        seminars = []
        if member and member.is_host:
            seminars = [seminar_card(s) for s in seminars_with_last_message().order_by('-id')]
        threshold = LiteConfig.get().vote_threshold
        ready = requests_with_votes().filter(status=MeetupRequest.Status.OPEN, vote_count__gte=threshold).count()
        return APIResponse.success({
            'meetups': [meetup_card(m, mine.get(m.id)) for m in meetups],
            'my_seminar': seminar_card(my_seminar) if my_seminar else None,
            'seminars': seminars,
            'ready_request_count': ready,
            'is_open': LiteConfig.get().is_open,
            'rsvp_closed': settings.LITE_RSVP_CLOSED,
        })


class MeetupCreateView(LiteView):
    permission_classes = [IsHost]

    def post(self, request):
        data = self.json_body()
        title = clean_text(data.get('title'), '제목', 1, 80)
        location = clean_text(data.get('location'), '장소', 1, 100)
        starts_at = parse_starts_at(data.get('starts_at'))
        capacity = parse_capacity(data.get('capacity'))
        if starts_at <= timezone.now():
            raise ApiError('시작 시각은 현재 이후여야 해요')
        description = data.get('description') or ''
        if not isinstance(description, str):
            raise ApiError('설명 형식이 올바르지 않아요')
        if len(description.strip()) > DESCRIPTION_MAX:
            raise ApiError(f'설명은 {DESCRIPTION_MAX}자 이내로 입력해 주세요')
        audience = parse_audience(data.get('audience'))
        join_guide = parse_join_guide(data.get('join_guide'))
        chat_url = parse_chat_url(data.get('chat_url'))
        request_id = data.get('request_id')

        with transaction.atomic():
            req = None
            if request_id not in (None, ''):
                req = MeetupRequest.objects.select_for_update().filter(pk=_to_int(request_id)).first()
                if req is None:
                    raise ApiError('요청을 찾을 수 없어요', 404)
                if req.status != MeetupRequest.Status.OPEN:
                    raise ApiError('이미 모임이 열린 요청이에요')
            meetup = Meetup.objects.create(
                title=title, description=description.strip(), audience=audience, starts_at=starts_at,
                location=location, capacity=capacity, from_request=req,
                join_guide=join_guide, chat_url=chat_url,
            )
            if req is not None:
                req.status = MeetupRequest.Status.DONE
                req.meetup = meetup
                req.save(update_fields=['status', 'meetup'])
        logger.info('LITE 모임 생성: id=%s request_id=%s', meetup.id, req.id if req else None)
        return APIResponse.created({'meetup': card_for(meetup.id, self.member)})


def parse_audience(value):
    """대상 한 줄. 비워 둘 수 있다."""
    if value is None:
        return ''
    if not isinstance(value, str):
        raise ApiError('대상 형식이 올바르지 않아요')
    value = value.strip()
    if len(value) > AUDIENCE_MAX:
        raise ApiError(f'대상은 {AUDIENCE_MAX}자 이내로 입력해 주세요')
    return value


def parse_join_guide(value):
    """참석 신청한 사람에게 보여 줄 안내 문구. 비워 둘 수 있다."""
    if value is None:
        return ''
    if not isinstance(value, str):
        raise ApiError('참석 안내 형식이 올바르지 않아요')
    value = value.strip()
    if len(value) > JOIN_GUIDE_MAX:
        raise ApiError(f'참석 안내는 {JOIN_GUIDE_MAX}자 이내로 입력해 주세요')
    return value


def parse_chat_url(value):
    """오픈채팅방 링크. 비워 둘 수 있고, 있으면 http(s) 주소만 받는다."""
    if value is None:
        return ''
    if not isinstance(value, str):
        raise ApiError('오픈채팅 링크 형식이 올바르지 않아요')
    value = value.strip()
    if not value:
        return ''
    if len(value) > CHAT_URL_MAX:
        raise ApiError(f'오픈채팅 링크는 {CHAT_URL_MAX}자 이내로 입력해 주세요')
    try:
        parts = urlsplit(value)
    except ValueError:
        parts = None
    if parts is None or parts.scheme not in ('http', 'https') or not parts.netloc or any(ch.isspace() for ch in value):
        raise ApiError('오픈채팅 링크는 http:// 또는 https://로 시작하는 올바른 주소여야 해요')
    return value


def _to_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        raise ApiError('요청 ID가 올바르지 않아요') from None


class MeetupDetailView(LiteView):
    permission_classes = []

    def get(self, request, meetup_id):
        member = self.member
        meetup = get_or_404(meetups_with_counts(), '모임을 찾을 수 없어요', pk=meetup_id)
        rsvp = Rsvp.objects.filter(member=member, meetup=meetup).first() if member else None
        joined = bool(rsvp and rsvp.status in JOINED_STATUSES)
        # 참석 안내와 오픈채팅 링크는 신청한 회원과 운영자에게만 보낸다
        can_see_guide = joined or bool(member and member.is_host)
        return APIResponse.success({
            'meetup': meetup_card(meetup, rsvp.status if rsvp else None),
            'description': meetup.description,
            'audience': meetup.audience,
            'join_guide': meetup.join_guide if can_see_guide else None,
            'chat_url': meetup.chat_url if can_see_guide else None,
            'is_open': LiteConfig.get().is_open,
            'rsvp_closed': settings.LITE_RSVP_CLOSED,
        })


def rsvp_notice(member, meetup, status, card):
    starts = meetup.starts_at.astimezone(KST)
    return (
        f'[모임 신청] {member.name}님 {RSVP_NOTICE_LABELS[status]}\n'
        f'{meetup.title} ({starts:%m/%d %H:%M})\n'
        f"참석 {card['going_count']}/{meetup.capacity}명, 미정 {card['maybe_count']}명"
    )


class RsvpView(LiteView):
    permission_classes = [IsMember, IsOpenOrHost]
    def put(self, request, meetup_id):
        member = self.member
        new_status = self.json_body().get('status')
        if new_status not in RSVP_NOTICE_LABELS:
            raise ApiError('참석 상태는 going, maybe, no 중 하나여야 해요')
        if settings.LITE_RSVP_CLOSED and new_status != Rsvp.Status.NO:
            raise ApiError('지금은 참석 신청을 받지 않아요', 403)
        with transaction.atomic():
            meetup = get_or_404(Meetup.objects.select_for_update(), '모임을 찾을 수 없어요', pk=meetup_id)
            ensure_not_cancelled(meetup)
            if meetup.starts_at + MEETUP_END_GRACE < timezone.now():
                raise ApiError('이미 끝난 모임이에요')
            rsvp = Rsvp.objects.filter(member=member, meetup=meetup).first()
            previous = rsvp.status if rsvp else None
            if previous != new_status:
                if new_status == Rsvp.Status.GOING:
                    going = Rsvp.objects.filter(meetup=meetup, status=Rsvp.Status.GOING).count()
                    if going >= meetup.capacity:
                        raise ApiError('정원이 찼어요', 409)
                if rsvp is None:
                    rsvp = Rsvp.objects.create(member=member, meetup=meetup, status=new_status)
                else:
                    rsvp.status = new_status
                    rsvp.save(update_fields=['status', 'updated_at'])
        card = card_for(meetup.id, member)
        if previous != new_status:
            send_telegram(rsvp_notice(member, meetup, new_status, card))
        return APIResponse.success({'meetup': card})


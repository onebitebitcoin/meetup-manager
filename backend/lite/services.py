"""LITE 공용 도메인 헬퍼: 시간대 판단, 메시지 추가, 쿼리셋."""
from datetime import datetime, time
from zoneinfo import ZoneInfo

from django.db import IntegrityError, transaction
from django.db.models import Count, F, Max, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone

from .models import ChatMessage, ChatRoom, Meetup, MeetupRequest, RoomRead, Rsvp, SeminarRequest

KST = ZoneInfo('Asia/Seoul')


def today_kst():
    return timezone.now().astimezone(KST).date()


def today_start_kst():
    return datetime.combine(today_kst(), time.min, tzinfo=KST)


def is_today(dt):
    return dt.astimezone(KST).date() == today_kst()


def add_message(room, body, kind=ChatMessage.Kind.SYSTEM, member=None):
    return ChatMessage.objects.create(room=room, member=member, kind=kind, body=body)


def meetups_with_counts():
    return Meetup.objects.select_related('room').annotate(
        going_count=Count('rsvps', filter=Q(rsvps__status=Rsvp.Status.GOING)),
        maybe_count=Count('rsvps', filter=Q(rsvps__status=Rsvp.Status.MAYBE)),
    )


def requests_with_votes():
    return MeetupRequest.objects.select_related('created_by').annotate(vote_count=Count('votes'))


def seminars_with_last_message():
    last_body = ChatMessage.objects.filter(room__seminar=OuterRef('pk')).order_by('-id').values('body')[:1]
    return SeminarRequest.objects.select_related('member', 'room').annotate(last_message=Subquery(last_body))


def mark_read(member, room, last_id):
    """member가 room에서 last_id까지 읽었다고 기록한다. 이미 더 뒤까지 읽었으면 그대로 둔다."""
    # 폴링마다 불리므로 흔한 경우(기록이 이미 있음)는 UPDATE 한 번으로 끝낸다
    if RoomRead.objects.filter(member=member, room=room, last_read_id__lt=last_id).update(last_read_id=last_id):
        return
    if not RoomRead.objects.filter(member=member, room=room).exists():
        try:
            with transaction.atomic():
                RoomRead.objects.create(member=member, room=room, last_read_id=last_id)
        except IntegrityError:
            mark_read(member, room, last_id)  # 동시에 다른 요청이 먼저 만든 경우


def unread_count(member, room):
    """member가 아직 읽지 않은 대화 수. 사람이 쓴 메시지만 세고 내가 쓴 것과 시스템·안내 문구는 뺀다."""
    last_read = RoomRead.objects.filter(member=member, room=room).values_list('last_read_id', flat=True).first() or 0
    return (
        ChatMessage.objects.filter(room=room, kind=ChatMessage.Kind.USER, id__gt=last_read)
        .exclude(member=member)
        .count()
    )


JOINED_STATUSES = (Rsvp.Status.GOING, Rsvp.Status.MAYBE)  # 채팅방에 들어갈 수 있는 참석 상태


def rooms_with_unread(member, base=None, limit=100, unread_only=False):
    """member 기준 채팅방 목록 쿼리셋. 회원이 쓴 메시지(kind=user)가 하나도 없는 방은 뺀다.
    마지막 사람 메시지와 안 읽은 수를 쿼리 한 번에 집계한다(방 수에 비례하지 않음)."""
    last = ChatMessage.objects.filter(room=OuterRef('pk'), kind=ChatMessage.Kind.USER).order_by('-id')
    read = RoomRead.objects.filter(room=OuterRef('pk'), member=member).values('last_read_id')[:1]
    unread = Q(messages__kind=ChatMessage.Kind.USER, messages__id__gt=F('read_id')) & ~Q(messages__member=member)
    rooms = (
        (ChatRoom.objects.all() if base is None else base)
        .select_related('meetup', 'seminar__member')
        .annotate(
            last_body=Subquery(last.values('body')[:1]),
            last_at=Subquery(last.values('created_at')[:1]),
            read_id=Coalesce(Subquery(read), 0),
        )
        .filter(last_at__isnull=False)
        .annotate(unread=Count('messages', filter=unread))
    )
    if unread_only:
        rooms = rooms.filter(unread__gt=0)
    return rooms.order_by(F('last_at').desc(nulls_last=True), '-id')[:limit]


def rooms_for_host(host, limit=100):
    """운영자용 채팅방 목록. 메시지가 없는 방은 보이지 않는다."""
    return rooms_with_unread(host, limit=limit)


def peer_read_id(room, member):
    """상대가 읽은 위치. 1:1 세미나 방에서만 의미가 있고 모임방은 None.
    회원이 보면 운영자들 중 가장 앞선 위치, 운영자가 보면 신청한 회원의 위치다(기록이 없으면 0)."""
    if room.kind != ChatRoom.Kind.SEMINAR:
        return None
    reads = RoomRead.objects.filter(room=room)
    if member.is_host:
        reads = reads.filter(member_id=room.seminar.member_id)
    else:
        reads = reads.filter(member__is_host=True)
    return reads.aggregate(top=Max('last_read_id'))['top'] or 0


def set_room_read(member, room, read):
    """member의 읽은 위치를 읽음(맨 끝까지) 또는 안 읽음(마지막 상대 메시지 직전)으로 바꾸고 안 읽은 수를 돌려준다.
    안 읽음으로 바꿀 상대 메시지가 없으면 None."""
    if read:
        last_id = ChatMessage.objects.filter(room=room).order_by('-id').values_list('id', flat=True).first()
        if last_id:
            mark_read(member, room, last_id)
        return unread_count(member, room)
    latest = (
        ChatMessage.objects.filter(room=room, kind=ChatMessage.Kind.USER).exclude(member=member)
        .order_by('-id').values_list('id', flat=True).first()
    )
    if latest is None:
        return None
    RoomRead.objects.update_or_create(member=member, room=room, defaults={'last_read_id': latest - 1})
    return unread_count(member, room)

from datetime import timedelta

from django.utils import timezone

from lite.models import ChatMessage, ChatRoom, Meetup, MeetupRequest, RequestVote, Rsvp
from lite.services import KST


def rsvp(client, headers, meetup, status):
    return client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': status}, format='json', **headers)


def create_payload(**over):
    data = {
        'title': '보드게임', 'starts_at': (timezone.now() + timedelta(days=2)).isoformat(),
        'location': '홍대', 'capacity': 8,
    }
    data.update(over)
    return data


def test_create_meetup(api_client, host, auth):
    r = api_client.post('/api/lite/meetups/', create_payload(description='설명'), format='json', **auth(host))
    assert r.status_code == 201
    card = r.json()['meetup']
    assert card['title'] == '보드게임' and card['going_count'] == 0 and card['from_request'] is False
    assert 'room_id' not in card and not ChatRoom.objects.exists()


def test_create_meetup_with_join_guide_and_chat_url(api_client, host, auth):
    payload = create_payload(join_guide=' 2층으로 오세요 ', chat_url='https://open.kakao.com/o/abc')
    r = api_client.post('/api/lite/meetups/', payload, format='json', **auth(host))
    assert r.status_code == 201
    meetup = Meetup.objects.get(pk=r.json()['meetup']['id'])
    assert meetup.join_guide == '2층으로 오세요' and meetup.chat_url == 'https://open.kakao.com/o/abc'
    bad = create_payload(chat_url='kakao')
    assert api_client.post('/api/lite/meetups/', bad, format='json', **auth(host)).status_code == 400


def test_create_meetup_from_request(api_client, host, member, auth):
    req = MeetupRequest.objects.create(title='등산', created_by=member)
    RequestVote.objects.create(request=req, member=member)
    r = api_client.post('/api/lite/meetups/', create_payload(request_id=req.id), format='json', **auth(host))
    assert r.status_code == 201 and r.json()['meetup']['from_request'] is True
    req.refresh_from_db()
    assert req.status == 'done' and req.meetup_id == r.json()['meetup']['id']
    again = api_client.post('/api/lite/meetups/', create_payload(request_id=req.id), format='json', **auth(host))
    assert again.status_code == 400


def test_create_meetup_unknown_request(api_client, host, auth):
    r = api_client.post('/api/lite/meetups/', create_payload(request_id=999), format='json', **auth(host))
    assert r.status_code == 404


def test_create_meetup_validation(api_client, host, auth):
    for over in [{'title': ''}, {'title': 'x' * 81}, {'capacity': 1}, {'capacity': 501}, {'capacity': 'abc'},
                 {'starts_at': 'bad'}, {'location': ''}]:
        r = api_client.post('/api/lite/meetups/', create_payload(**over), format='json', **auth(host))
        assert r.status_code == 400, over
        assert r.json()['error']


def test_home_filters_past_and_orders(api_client, member, auth, make_meetup):
    make_meetup('나중', days=3)
    make_meetup('먼저', days=1)
    make_meetup('어제', days=-2)
    r = api_client.get('/api/lite/home/', **auth(member))
    assert r.status_code == 200
    body = r.json()
    assert [m['title'] for m in body['meetups']] == ['먼저', '나중']
    assert body['my_seminar'] is None and body['seminars'] == [] and body['ready_request_count'] == 0


def test_home_card_includes_thumbnail_or_null(api_client, member, auth, make_meetup):
    with_image = make_meetup('이미지', days=1)
    with_image.image_url = '/media/meetups/a.png'
    with_image.thumb_url = '/media/lite/thumbs/a.webp'
    with_image.save(update_fields=['image_url', 'thumb_url'])
    make_meetup('없음', days=2)
    cards = api_client.get('/api/lite/home/', **auth(member)).json()['meetups']
    # 카드에는 원본 주소 없이 작은 썸네일 주소만 보낸다
    assert [c['thumb_url'] for c in cards] == ['/media/lite/thumbs/a.webp', None]
    assert all('image_url' not in c for c in cards)


def test_home_keeps_meetup_earlier_today(api_client, member, auth, make_meetup):
    meetup = make_meetup('오전 모임')
    now_kst = timezone.now().astimezone(KST)
    meetup.starts_at = now_kst.replace(hour=0, minute=1, second=0, microsecond=0)
    meetup.save()
    r = api_client.get('/api/lite/home/', **auth(member))
    assert [m['title'] for m in r.json()['meetups']] == ['오전 모임']
    assert r.json()['meetups'][0]['is_today'] is True


def test_home_ready_request_count(api_client, member, make_member, auth):
    req = MeetupRequest.objects.create(title='r', created_by=member)
    for i in range(5):
        RequestVote.objects.create(request=req, member=make_member(f'v{i}'))
    assert api_client.get('/api/lite/home/', **auth(member)).json()['ready_request_count'] == 1


def test_rsvp_flow(api_client, member, auth, make_meetup):
    meetup = make_meetup()
    r = rsvp(api_client, auth(member), meetup, 'going')
    assert r.status_code == 200
    assert r.json()['meetup']['my_status'] == 'going' and r.json()['meetup']['going_count'] == 1
    assert rsvp(api_client, auth(member), meetup, 'going').status_code == 200
    r = rsvp(api_client, auth(member), meetup, 'maybe')
    assert r.json()['meetup']['going_count'] == 0 and r.json()['meetup']['maybe_count'] == 1
    rsvp(api_client, auth(member), meetup, 'no')
    assert Rsvp.objects.get(member=member).status == 'no'
    assert not ChatMessage.objects.exists()


def test_detail_shows_join_guide_and_chat_url_only_to_attendees_and_host(
    api_client, member, make_member, host, auth, make_meetup
):
    meetup = make_meetup()
    meetup.join_guide = '2층으로 오세요'
    meetup.chat_url = 'https://open.kakao.com/o/abc'
    meetup.save()

    def detail(headers):
        body = api_client.get(f'/api/lite/meetups/{meetup.id}/', **headers).json()
        return body['join_guide'], body['chat_url']

    hidden = (None, None)
    shown = ('2층으로 오세요', 'https://open.kakao.com/o/abc')
    assert detail({}) == hidden
    assert detail(auth(member)) == hidden
    rsvp(api_client, auth(member), meetup, 'going')
    assert detail(auth(member)) == shown
    maybe = make_member('미정인 사람')
    rsvp(api_client, auth(maybe), meetup, 'maybe')
    assert detail(auth(maybe)) == shown
    rsvp(api_client, auth(member), meetup, 'no')
    assert detail(auth(member)) == hidden
    assert detail(auth(host)) == shown


def test_rsvp_invalid_status(api_client, member, auth, make_meetup):
    assert rsvp(api_client, auth(member), make_meetup(), 'zzz').status_code == 400


def test_rsvp_unknown_meetup(api_client, member, auth):
    r = api_client.put('/api/lite/meetups/999/rsvp/', {'status': 'going'}, format='json', **auth(member))
    assert r.status_code == 404


def test_rsvp_capacity_exceeded(api_client, member, make_member, auth, make_meetup):
    meetup = make_meetup(capacity=2)
    for n in ('a', 'b'):
        assert rsvp(api_client, auth(make_member(n)), meetup, 'going').status_code == 200
    r = rsvp(api_client, auth(member), meetup, 'going')
    assert r.status_code == 409 and r.json() == {'error': '정원이 찼어요'}
    assert rsvp(api_client, auth(member), meetup, 'maybe').status_code == 200
    assert not Rsvp.objects.filter(member=member, status='going').exists()


def test_detail_has_no_checkin_fields(api_client, host, auth, make_meetup):
    meetup = make_meetup(days=0)
    meetup.starts_at = timezone.now()
    meetup.save()
    body = api_client.get(f'/api/lite/meetups/{meetup.id}/', **auth(host)).json()
    assert not {'checkin_code', 'checked_in', 'checked_in_count'} & body.keys()
    assert api_client.get('/api/lite/meetups/999/', **auth(host)).status_code == 404


def test_checkin_endpoint_removed(api_client, member, auth, make_meetup):
    meetup = make_meetup(days=0)
    r = api_client.post(f'/api/lite/meetups/{meetup.id}/checkin/', {'code': '1234'}, format='json', **auth(member))
    assert r.status_code == 404


def test_create_meetup_with_audience_and_detail_shows_info(api_client, host, member, auth):
    payload = create_payload(description='멀티시그 지갑을 직접 만들어 봅니다', audience='  비트코인을 처음 접하는 분  ')
    r = api_client.post('/api/lite/meetups/', payload, format='json', **auth(host))
    assert r.status_code == 201
    meetup_id = r.json()['meetup']['id']

    # 신청하지 않은 회원과 이름 없는 방문자도 상세 안내(내용, 대상)를 본다
    for headers in (auth(member), {}):
        body = api_client.get(f'/api/lite/meetups/{meetup_id}/', **headers).json()
        assert body['description'] == '멀티시그 지갑을 직접 만들어 봅니다'
        assert body['audience'] == '비트코인을 처음 접하는 분'


def test_create_meetup_audience_validation(api_client, host, auth):
    for bad in ['x' * 101, 5]:
        r = api_client.post('/api/lite/meetups/', create_payload(audience=bad), format='json', **auth(host))
        assert r.status_code == 400, bad


def test_detail_without_audience_is_empty_string(api_client, member, auth, make_meetup):
    body = api_client.get(f'/api/lite/meetups/{make_meetup().id}/', **auth(member)).json()
    assert body['audience'] == ''

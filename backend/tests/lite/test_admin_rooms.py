
from django.db import connection
from django.test.utils import CaptureQueriesContext

from lite.models import ChatMessage, RoomRead, SeminarRequest

URL = '/api/lite/admin/rooms/'


def say(room, member, body='안녕', **kw):
    return ChatMessage.objects.create(room=room, member=member, kind=ChatMessage.Kind.USER, body=body, **kw)


def get(client, headers):
    return client.get(URL, **headers)


def test_권한(api_client, member, host, auth):
    assert get(api_client, {}).status_code == 401
    assert get(api_client, auth(member)).status_code == 403
    r = get(api_client, auth(host))
    assert r.status_code == 200 and r.json() == {'rooms': []}


def room_of(make_member, name):
    """name 회원의 1:1 세미나 방(남은 채팅방은 세미나 방뿐이다)."""
    member = make_member(name)
    return SeminarRequest.objects.create(member=member).room, member


def test_세미나_방을_최근_순으로_돌려준다(api_client, host, make_member, auth):
    old, a = room_of(make_member, '가')
    new, b = room_of(make_member, '나')
    quiet, _ = room_of(make_member, '다')
    say(old, a, 'old')
    say(new, b, 'new')
    r = get(api_client, auth(host)).json()['rooms']
    assert [x['room_id'] for x in r] == [new.id, old.id]
    assert quiet.id not in [x['room_id'] for x in r]
    assert r[0]['kind'] == 'seminar' and r[0]['seminar_id'] == new.seminar_id and r[0]['title'] == '1:1 · 나'
    assert r[0]['cancelled'] is False
    assert r[0]['last_message']['body'] == 'new' and r[0]['unread_count'] == 1


def test_마지막_메시지는_사람이_쓴_것만_보고_첨부만_있으면_본문이_빈다(api_client, host, make_member, auth):
    room, guest = room_of(make_member, '손님')
    say(room, guest, '사람 말')
    say(room, guest, '', attachment='lite/chat/x.png', attachment_kind='image')
    ChatMessage.objects.create(room=room, kind=ChatMessage.Kind.SYSTEM, body='시스템')
    item = get(api_client, auth(host)).json()['rooms'][0]
    assert item['last_message']['body'] == ''
    assert item['unread_count'] == 2


def test_안_읽은_수는_읽은_위치와_내_메시지를_뺀다(api_client, host, make_member, auth):
    room, guest = room_of(make_member, '손님')
    first = say(room, guest, '1')
    say(room, host, '내가 쓴 것')
    say(room, guest, '2')
    RoomRead.objects.create(member=host, room=room, last_read_id=first.id)
    assert get(api_client, auth(host)).json()['rooms'][0]['unread_count'] == 1


def test_쿼리_수는_방_수에_비례하지_않는다(api_client, host, make_member, auth):
    def count():
        with CaptureQueriesContext(connection) as ctx:
            assert get(api_client, auth(host)).status_code == 200
        return len(ctx)

    room, guest = room_of(make_member, '처음')
    say(room, guest, 'hi')
    base = count()
    for i in range(6):
        room, guest = room_of(make_member, f'회원{i}')
        say(room, guest, 'hi')
    assert count() == base


def test_100개로_제한한다(api_client, host, make_member, auth):
    for i in range(103):
        room, guest = room_of(make_member, f'm{i}')
        say(room, guest)
    assert len(get(api_client, auth(host)).json()['rooms']) == 100


def test_회원_메시지가_없는_방은_안내와_시스템_글만_있어도_뺀다(api_client, host, member, auth):
    room = SeminarRequest.objects.create(member=member).room
    ChatMessage.objects.create(room=room, kind=ChatMessage.Kind.GUIDE, body='안내')
    ChatMessage.objects.create(room=room, kind=ChatMessage.Kind.SYSTEM, body='일정 확정')
    assert get(api_client, auth(host)).json() == {'rooms': []}

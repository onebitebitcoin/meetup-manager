from lite.models import ChatMessage, RoomRead, SeminarRequest

URL = '/api/lite/unread/'


def say(room, member, body='안녕'):
    return ChatMessage.objects.create(room=room, member=member, kind=ChatMessage.Kind.USER, body=body)


def test_회원은_내_세미나_방의_안_읽은_수를_받는다(api_client, member, host, make_member, auth):
    mine = SeminarRequest.objects.create(member=member).room
    other = SeminarRequest.objects.create(member=make_member('남')).room
    say(mine, host, '답변1')
    say(mine, host, '답변2')
    say(other, host, '남의 방')
    data = api_client.get(URL, **auth(member)).json()
    assert data['total'] == 2
    assert [r['room_id'] for r in data['rooms']] == [mine.id]


def test_방을_열어_읽으면_줄어든다(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    last = say(room, host)
    RoomRead.objects.create(member=member, room=room, last_read_id=last.id)
    assert api_client.get(URL, **auth(member)).json() == {'total': 0, 'rooms': [
        {'room_id': room.id, 'seminar_id': room.seminar_id, 'title': f'1:1 · {member.name}',
         'last_message': '안녕', 'unread_count': 0}]}


def test_운영자는_글이_있는_세미나_방만_합계와_함께_받는다(api_client, host, make_member, make_meetup, auth):
    a, b, empty = (make_member(n) for n in ('가', '나', '빈'))
    ra = SeminarRequest.objects.create(member=a).room
    rb = SeminarRequest.objects.create(member=b).room
    SeminarRequest.objects.create(member=empty)
    ChatMessage.objects.create(room=ra, kind=ChatMessage.Kind.GUIDE, body='안내')
    say(ra, a)
    say(rb, b)
    say(rb, b)
    say(make_meetup().room, a, '모임방 글은 제외')
    data = api_client.get(URL, **auth(host)).json()
    assert data['total'] == 3
    assert [r['unread_count'] for r in data['rooms']] == [2, 1]
    assert {r['title'] for r in data['rooms']} == {'1:1 · 가', '1:1 · 나'}


def test_안내만_있는_방은_빈_방으로_본다(api_client, host, member, auth):
    room = SeminarRequest.objects.create(member=member).room
    ChatMessage.objects.create(room=room, kind=ChatMessage.Kind.GUIDE, body='안내')
    assert api_client.get(URL, **auth(host)).json() == {'total': 0, 'rooms': []}


def test_토큰이_없으면_401(api_client):
    assert api_client.get(URL).status_code == 401


def test_참석_상태와_채팅방_접근은_같은_기준을_따른다(api_client, host, member, make_meetup, auth):
    meetup = make_meetup()
    for status, allowed in (('going', 200), ('maybe', 200), ('no', 403)):
        api_client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': status}, format='json', **auth(member))
        room = api_client.get(f'/api/lite/rooms/{meetup.room.id}/messages/', **auth(member))
        assert room.status_code == allowed, status
        detail = api_client.get(f'/api/lite/admin/meetups/{meetup.id}/', **auth(host)).json()
        assert [a['status'] for a in detail['attendees']] == [status]
        home = api_client.get('/api/lite/home/', **auth(member)).json()
        assert home['meetups'][0]['my_status'] == status

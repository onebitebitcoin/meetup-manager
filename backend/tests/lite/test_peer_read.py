from lite.models import ChatMessage, RoomRead, SeminarRequest


def say(room, member, body='안녕'):
    return ChatMessage.objects.create(room=room, member=member, kind=ChatMessage.Kind.USER, body=body)


def messages(client, headers, room, **params):
    return client.get(f'/api/lite/rooms/{room.id}/messages/', params, **headers).json()


def set_read(client, headers, room, read):
    return client.put(f'/api/lite/admin/rooms/{room.id}/read/', {'read': read}, format='json', **headers)


def test_세미나방_응답에_상대의_읽은_위치를_싣는다(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    mine = say(room, member, '질문')
    # 운영자가 아직 안 열었으면 0
    assert messages(api_client, auth(member), room)['peer_read_id'] == 0
    # 운영자가 열면 회원 화면의 상대 위치가 올라간다
    messages(api_client, auth(host), room)
    first = messages(api_client, auth(member), room)
    assert first['peer_read_id'] == mine.id
    reply = say(room, host, '답장')
    # 회원이 보기 전: 운영자 화면의 상대(회원) 위치는 질문까지
    assert messages(api_client, auth(host), room, after=reply.id)['peer_read_id'] == mine.id
    # 폴링(after)에도 실린다. 회원이 열면 답장까지 읽음
    polled = messages(api_client, auth(member), room, after=mine.id)
    assert polled['peer_read_id'] == mine.id
    assert messages(api_client, auth(host), room, after=reply.id)['peer_read_id'] == reply.id


def test_회원은_운영자_여러_명_중_가장_앞선_위치를_본다(api_client, member, host, make_member, auth):
    other = make_member('두번째 운영자', is_host=True)
    room = SeminarRequest.objects.create(member=member).room
    last = say(room, member)
    RoomRead.objects.create(member=host, room=room, last_read_id=1)
    RoomRead.objects.create(member=other, room=room, last_read_id=last.id)
    assert messages(api_client, auth(member), room)['peer_read_id'] == last.id


def test_모임방에는_읽음_위치가_없다(api_client, member, host, auth, make_meetup):
    meetup = make_meetup()
    api_client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': 'going'}, format='json', **auth(member))
    assert messages(api_client, auth(member), meetup.room)['peer_read_id'] is None


def test_운영자는_방을_안_읽음으로_되돌린다(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    say(room, member, '첫 질문')
    last = say(room, member, '둘째 질문')
    messages(api_client, auth(host), room)
    assert RoomRead.objects.get(member=host, room=room).last_read_id == last.id
    r = set_read(api_client, auth(host), room, False)
    assert r.status_code == 200 and r.json()['unread_count'] == 1
    assert RoomRead.objects.get(member=host, room=room).last_read_id == last.id - 1
    r = set_read(api_client, auth(host), room, True)
    assert r.json()['unread_count'] == 0
    assert RoomRead.objects.get(member=host, room=room).last_read_id == last.id


def test_읽음_기록이_없어도_안_읽음으로_표시된다(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    say(room, member)
    assert set_read(api_client, auth(host), room, False).json()['unread_count'] == 1
    assert set_read(api_client, auth(host), room, True).json()['unread_count'] == 0


def test_상대_메시지가_없으면_안_읽음으로_바꿀_수_없다(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    say(room, host, '먼저 말을 건다')
    assert set_read(api_client, auth(host), room, False).status_code == 400


def test_권한과_입력_검증(api_client, member, host, auth):
    room = SeminarRequest.objects.create(member=member).room
    assert set_read(api_client, {}, room, True).status_code == 401
    assert set_read(api_client, auth(member), room, True).status_code == 403
    assert api_client.put(f'/api/lite/admin/rooms/{room.id}/read/', {'read': 'yes'}, format='json', **auth(host)).status_code == 400
    assert set_read(api_client, auth(host), type('R', (), {'id': 99999}), True).status_code == 404

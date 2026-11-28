import json
from unittest import mock

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from lite.models import ChatRoom, SeminarRequest


class InlineThread:
    def __init__(self, target, args=(), daemon=None):
        self.target, self.args = target, args

    def start(self):
        self.target(*self.args)


@pytest.fixture
def telegram(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.TELEGRAM_BOT_TOKEN = 'test-token'
    settings.TELEGRAM_CHAT_ID = '42'
    with mock.patch('lite.notify.threading.Thread', InlineThread), \
            mock.patch('lite.notify.urlopen') as urlopen:
        yield urlopen


@pytest.fixture
def seminar_room(member):
    seminar = SeminarRequest.objects.create(member=member)
    return ChatRoom.objects.get(seminar=seminar)


def sent_texts(urlopen):
    return [json.loads(call.args[0].data)['text'] for call in urlopen.call_args_list]


def say(api_client, room, headers, body):
    return api_client.post(f'/api/lite/rooms/{room.id}/messages/', {'body': body}, format='json', **headers)


def test_seminar_messages_notify_the_operator(telegram, api_client, member, seminar_room, auth):
    h = auth(member)
    assert say(api_client, seminar_room, h, '셀프 커스터디 배우고 싶어요').status_code == 201
    assert say(api_client, seminar_room, h, '주말이 좋아요').status_code == 201

    assert sent_texts(telegram) == [
        '[1:1 세미나] 민수님\n셀프 커스터디 배우고 싶어요',
        '[1:1 세미나] 민수님\n주말이 좋아요',
    ]


def test_meetup_room_message_names_the_meetup_and_trims_long_text(
    telegram, api_client, host, member, make_meetup, auth
):
    meetup = make_meetup()
    api_client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': 'going'}, format='json', **auth(member))
    telegram.reset_mock()

    assert say(api_client, meetup.room, auth(member), '가' * 500).status_code == 201

    assert sent_texts(telegram) == [f'[채팅] 독서 모임 · 민수님\n{"가" * 200}…']


def test_operator_messages_are_not_notified(telegram, api_client, host, seminar_room, auth):
    assert say(api_client, seminar_room, auth(host), '안녕하세요').status_code == 201
    telegram.assert_not_called()


def test_file_upload_is_notified(telegram, api_client, member, seminar_room, auth):
    upload = SimpleUploadedFile('memo.txt', b'hello', content_type='text/plain')

    response = api_client.post(
        f'/api/lite/rooms/{seminar_room.id}/files/', {'file': upload}, format='multipart', **auth(member)
    )

    assert response.status_code == 201, response.json()
    assert sent_texts(telegram) == ['[1:1 세미나] 민수님\n(첨부 파일)']

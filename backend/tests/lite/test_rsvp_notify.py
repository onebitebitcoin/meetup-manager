import json
from datetime import datetime
from unittest import mock
from urllib.error import URLError
from zoneinfo import ZoneInfo

import pytest

from lite.models import Meetup

KST = ZoneInfo('Asia/Seoul')


class InlineThread:
    def __init__(self, target, args=(), daemon=None):
        self.target, self.args = target, args

    def start(self):
        self.target(*self.args)


@pytest.fixture
def telegram(settings):
    settings.TELEGRAM_BOT_TOKEN = 'test-token'
    settings.TELEGRAM_CHAT_ID = '42'
    with mock.patch('lite.notify.threading.Thread', InlineThread), \
            mock.patch('lite.notify.urlopen') as urlopen:
        yield urlopen


@pytest.fixture
def meetup(db):
    return Meetup.objects.create(
        title='거래소 탈출', starts_at=datetime(2099, 12, 13, 13, 0, tzinfo=KST),
        location='카페', capacity=10,
    )


def sent_texts(urlopen):
    return [json.loads(call.args[0].data)['text'] for call in urlopen.call_args_list]


def rsvp(api_client, meetup, headers, status):
    return api_client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': status}, format='json', **headers)


def test_each_status_change_sends_one_message(telegram, api_client, member, meetup, auth):
    h = auth(member)
    for status in ('going', 'going', 'maybe', 'no'):
        assert rsvp(api_client, meetup, h, status).status_code == 200

    assert sent_texts(telegram) == [
        '[모임 신청] 민수님 참석\n거래소 탈출 (12/13 13:00)\n참석 1/10명, 미정 0명',
        '[모임 신청] 민수님 미정\n거래소 탈출 (12/13 13:00)\n참석 0/10명, 미정 1명',
        '[모임 신청] 민수님 불참\n거래소 탈출 (12/13 13:00)\n참석 0/10명, 미정 0명',
    ]
    request = telegram.call_args.args[0]
    assert request.full_url == 'https://api.telegram.org/bottest-token/sendMessage'
    assert json.loads(request.data)['chat_id'] == '42'


def test_send_failure_keeps_rsvp_successful_and_hides_token(telegram, api_client, member, meetup, auth, caplog):
    telegram.side_effect = URLError('down')

    response = rsvp(api_client, meetup, auth(member), 'going')

    assert response.status_code == 200
    assert response.json()['meetup']['my_status'] == 'going'
    assert '텔레그램 알림 실패' in caplog.text
    assert 'test-token' not in caplog.text


@pytest.mark.parametrize('missing', ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'])
def test_nothing_is_sent_without_configuration(telegram, settings, api_client, member, meetup, auth, missing):
    setattr(settings, missing, '')

    assert rsvp(api_client, meetup, auth(member), 'going').status_code == 200
    telegram.assert_not_called()

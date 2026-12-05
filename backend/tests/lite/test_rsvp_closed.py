from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from lite.models import Meetup, Rsvp

KST = ZoneInfo('Asia/Seoul')


@pytest.fixture(autouse=True)
def rsvp_closed(settings):
    settings.LITE_RSVP_CLOSED = True


@pytest.fixture
def meetup(db):
    return Meetup.objects.create(
        title='거래소 탈출', starts_at=datetime(2099, 12, 13, 13, 0, tzinfo=KST),
        location='카페', capacity=10,
    )


def rsvp(api_client, meetup, headers, status):
    return api_client.put(f'/api/lite/meetups/{meetup.id}/rsvp/', {'status': status}, format='json', **headers)


@pytest.mark.parametrize('status', ['going', 'maybe'])
def test_closed_rejects_new_rsvp(api_client, member, meetup, auth, status):
    response = rsvp(api_client, meetup, auth(member), status)

    assert response.status_code == 403
    assert '신청을 받지 않아요' in response.json()['error']
    assert not Rsvp.objects.filter(member=member, meetup=meetup).exists()


def test_closed_still_allows_cancel(api_client, member, meetup, auth):
    Rsvp.objects.create(member=member, meetup=meetup, status=Rsvp.Status.GOING)

    response = rsvp(api_client, meetup, auth(member), 'no')

    assert response.status_code == 200
    assert Rsvp.objects.get(member=member, meetup=meetup).status == Rsvp.Status.NO


def test_home_and_detail_report_closed(api_client, member, meetup, auth):
    h = auth(member)

    assert api_client.get('/api/lite/home/', **h).json()['rsvp_closed'] is True
    assert api_client.get(f'/api/lite/meetups/{meetup.id}/', **h).json()['rsvp_closed'] is True

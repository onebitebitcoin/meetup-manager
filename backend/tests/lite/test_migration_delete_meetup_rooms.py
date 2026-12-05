from datetime import timedelta

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone

from .test_migration_remove_rsvp_removed_at import migrate_to

BEFORE = [('lite', '0015_remove_rsvp_removed_at')]
AFTER = [('lite', '0016_delete_meetup_rooms')]


@pytest.fixture
def back_to_latest():
    yield
    migrate_to(MigrationExecutor(connection).loader.graph.leaf_nodes())


@pytest.mark.django_db(transaction=True)
@pytest.mark.usefixtures('back_to_latest')
def test_meetup_rooms_are_deleted_and_seminar_rooms_kept():
    apps = migrate_to(BEFORE)
    Member = apps.get_model('lite', 'Member')
    Meetup = apps.get_model('lite', 'Meetup')
    SeminarRequest = apps.get_model('lite', 'SeminarRequest')
    ChatRoom = apps.get_model('lite', 'ChatRoom')
    ChatMessage = apps.get_model('lite', 'ChatMessage')
    RoomRead = apps.get_model('lite', 'RoomRead')
    member = Member.objects.create(name='해맑은 오리', token='t1')
    meetup = Meetup.objects.create(
        title='거래소 탈출', starts_at=timezone.now() + timedelta(days=1), location='카페', capacity=10,
    )
    meetup_room = ChatRoom.objects.create(kind='meetup', meetup=meetup)
    pinned = ChatMessage.objects.create(room=meetup_room, member=member, body='공지')
    meetup_room.pinned_message = pinned
    meetup_room.save()
    RoomRead.objects.create(member=member, room=meetup_room, last_read_id=pinned.id)
    seminar_room = ChatRoom.objects.create(kind='seminar', seminar=SeminarRequest.objects.create(member=member))
    ChatMessage.objects.create(room=seminar_room, member=member, body='세미나 문의')

    apps = migrate_to(AFTER)

    ChatRoom = apps.get_model('lite', 'ChatRoom')
    ChatMessage = apps.get_model('lite', 'ChatMessage')
    assert list(ChatRoom.objects.values_list('kind', flat=True)) == ['seminar']
    assert list(ChatMessage.objects.values_list('body', flat=True)) == ['세미나 문의']
    assert apps.get_model('lite', 'RoomRead').objects.count() == 0
    assert apps.get_model('lite', 'Meetup').objects.count() == 1

"""모임 채팅방을 없앤다: 모임방의 메시지(첨부 파일 포함)·읽음 기록·방을 지운다. 1:1 세미나 방은 그대로 둔다.

되돌릴 수 없는 삭제이므로 운영 DB는 배포 전에 백업한다(reverse는 아무것도 하지 않는다).
"""
import logging

from django.db import migrations

logger = logging.getLogger(__name__)


def delete_meetup_rooms(apps, schema_editor):
    ChatRoom = apps.get_model('lite', 'ChatRoom')
    ChatMessage = apps.get_model('lite', 'ChatMessage')
    rooms = ChatRoom.objects.filter(kind='meetup')
    files = ChatMessage.objects.filter(room__in=rooms).exclude(attachment='')
    for message in files.iterator():
        try:
            message.attachment.delete(save=False)
        except OSError:
            logger.warning('모임방 첨부 파일 삭제 실패: message_id=%s', message.id, exc_info=True)
    # 고정 공지가 메시지를 가리키므로 먼저 끊고, 방을 지우면 메시지·읽음 기록은 CASCADE로 함께 지워진다
    rooms.update(pinned_message=None)
    deleted, _ = rooms.delete()
    logger.info('모임 채팅방 삭제: rows=%s', deleted)


class Migration(migrations.Migration):

    dependencies = [
        ('lite', '0015_remove_rsvp_removed_at'),
    ]

    operations = [
        migrations.RunPython(delete_meetup_rooms, migrations.RunPython.noop),
    ]

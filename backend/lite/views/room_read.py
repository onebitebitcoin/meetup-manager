import logging

from meetups.views.helpers import APIResponse

from ..auth import IsHost
from ..models import ChatRoom
from ..services import set_room_read
from .base import ApiError, LiteView, get_or_404

logger = logging.getLogger(__name__)


class AdminRoomReadView(LiteView):
    """운영자가 방을 읽음/안 읽음으로 표시한다(운영자 본인의 읽은 위치만 바꾼다)."""

    permission_classes = [IsHost]

    def put(self, request, room_id):
        room = get_or_404(ChatRoom.objects, '채팅방을 찾을 수 없어요', pk=room_id)
        read = self.json_body().get('read')
        if not isinstance(read, bool):
            raise ApiError('read 값이 올바르지 않아요')
        unread = set_room_read(self.member, room, read)
        if unread is None:
            raise ApiError('안 읽음으로 표시할 메시지가 없어요')
        logger.info('LITE 방 읽음 표시: room_id=%s read=%s', room_id, read)
        return APIResponse.success({'unread_count': unread})

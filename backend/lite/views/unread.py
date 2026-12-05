from meetups.views.helpers import APIResponse

from ..auth import IsMember, IsOpenOrHost
from ..models import ChatRoom
from ..services import rooms_with_unread
from .base import LiteView


class UnreadRoomsView(LiteView):
    """플로팅 버튼용 1:1 세미나 방 목록과 안 읽은 수.
    회원은 내 세미나 방, 운영자는 회원이 쓴 글이 있는 모든 세미나 방을 받는다(최근 대화순)."""

    permission_classes = [IsMember, IsOpenOrHost]

    def get(self, request):
        base = ChatRoom.objects.filter(kind=ChatRoom.Kind.SEMINAR)
        if not self.member.is_host:
            base = base.filter(seminar__member=self.member)
        rooms = [
            {
                'room_id': room.id,
                'seminar_id': room.seminar_id,
                'title': f'1:1 · {room.seminar.member.name}',
                'last_message': room.last_body,
                'unread_count': room.unread,
            }
            for room in rooms_with_unread(self.member, base=base)
        ]
        return APIResponse.success({'total': sum(r['unread_count'] for r in rooms), 'rooms': rooms})

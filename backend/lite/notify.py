"""운영자에게 보내는 텔레그램 알림."""
import json
import logging
import threading
from urllib.request import Request, urlopen

from django.conf import settings

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 5


def send_telegram(text):
    """설정이 있으면 별도 스레드로 보낸다. 전송 지연이나 실패가 요청 처리에 영향을 주지 않는다."""
    token, chat_id = settings.TELEGRAM_BOT_TOKEN, settings.TELEGRAM_CHAT_ID
    if not token or not chat_id:
        return
    threading.Thread(target=_post, args=(token, chat_id, text), daemon=True).start()


def _post(token, chat_id, text):
    request = Request(
        f'https://api.telegram.org/bot{token}/sendMessage',
        data=json.dumps({'chat_id': chat_id, 'text': text}).encode(),
        headers={'Content-Type': 'application/json'},
    )
    try:
        with urlopen(request, timeout=TIMEOUT_SECONDS):
            pass
    except Exception as error:
        # URL에 봇 토큰이 들어 있으므로 예외 종류와 상태 코드만 남긴다
        logger.error('텔레그램 알림 실패: %s %s', type(error).__name__, getattr(error, 'code', ''))

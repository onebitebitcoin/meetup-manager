from pathlib import Path

from django.conf import settings
from django.conf.urls.static import static
from django.http import FileResponse, Http404
from django.urls import include, path, re_path
from django.views.static import serve

from .cache_headers import NO_CACHE


def serve_spa(request, path=''):
    spa_index = Path(settings.BASE_DIR) / 'frontend_dist' / 'index.html'
    if spa_index.exists():
        response = FileResponse(open(spa_index, 'rb'), content_type='text/html')
        # 화면 HTML은 캐시하지 않아 새 배포(공지 포함)가 바로 보이게 한다
        response['Cache-Control'] = NO_CACHE
        return response
    raise Http404("Frontend not built")


urlpatterns = [
    path('', include('meetups.urls')),
    path('', include('lite.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif settings.SERVE_MEDIA_FILES:
    urlpatterns += [
        re_path(
            rf"^{settings.MEDIA_URL.lstrip('/')}(?P<path>.*)$",
            serve,
            {"document_root": settings.MEDIA_ROOT},
        ),
    ]

# Vue SPA catch-all: 모든 비-API 경로에서 index.html 반환 (Vue Router가 클라이언트에서 처리)
urlpatterns += [
    re_path(r'^(?!api/|static/|media/).*$', serve_spa, name='spa'),
]

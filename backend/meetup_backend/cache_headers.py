"""배포가 바로 보이도록 화면 진입 파일에는 브라우저 캐시를 쓰지 않게 한다.

해시가 붙은 /assets/* 파일은 오래 캐시해도 되지만, 그 파일 이름을 담은 index.html과
서비스 워커(sw.js) 쪽 파일이 캐시되면 새 배포가 사용자에게 늦게 보인다.
"""

NO_CACHE = 'no-cache, no-store, must-revalidate'
NO_CACHE_FILES = frozenset({'index.html', 'sw.js', 'registerSW.js', 'manifest.webmanifest'})


def add_no_cache_headers(headers, path, url):
    """WhiteNoise WHITENOISE_ADD_HEADERS_FUNCTION: 진입 파일만 캐시를 끈다."""
    if url.rsplit('/', 1)[-1] in NO_CACHE_FILES:
        headers['Cache-Control'] = NO_CACHE

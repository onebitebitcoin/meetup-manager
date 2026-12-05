import pytest
from django.test import override_settings

from meetup_backend.cache_headers import NO_CACHE, add_no_cache_headers


@pytest.mark.parametrize('url', ['/sw.js', '/registerSW.js', '/manifest.webmanifest', '/index.html'])
def test_entry_files_are_not_cached(url):
    headers = {'Cache-Control': 'max-age=60, public'}

    add_no_cache_headers(headers, f'/app{url}', url)

    assert headers['Cache-Control'] == NO_CACHE


def test_hashed_assets_keep_long_cache():
    headers = {'Cache-Control': 'max-age=315360000, public, immutable'}

    add_no_cache_headers(headers, '/app/assets/index-3d580505.js', '/assets/index-3d580505.js')

    assert headers['Cache-Control'] == 'max-age=315360000, public, immutable'


@pytest.mark.django_db
def test_spa_html_is_not_cached(client, tmp_path):
    dist = tmp_path / 'frontend_dist'
    dist.mkdir()
    (dist / 'index.html').write_text('<!doctype html>', encoding='utf-8')

    with override_settings(BASE_DIR=tmp_path):
        response = client.get('/m/1/info')

    assert response.status_code == 200
    assert response['Cache-Control'] == NO_CACHE

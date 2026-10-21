"""Collect official directory facts, not vineyard locations or ownership.

Run from repository root: python3 scripts/collect_ribera_directory.py
Raw HTML is cached locally; remove the cache explicitly to refresh a snapshot.
"""
import html
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

BASE = 'https://www.riberadelduero.es'
SOURCE = BASE + '/bodegas/resultados'
RAW = Path('.data/raw/ribera')
OUTPUT = Path('docs/ribera-directory-research.json')


def fetch(page):
    path = RAW / ('wineries.html' if page == 0 else f'wineries-{page}.html')
    if not path.exists():
        with urlopen(f'{SOURCE}?termino=&page={page}', timeout=60) as response:
            data = response.read().decode('utf-8')
        if 'bodega--title' not in data:
            raise ValueError(f'Missing directory records on page {page}')
        path.write_text(data)
        time.sleep(0.3)
    return path.read_text()


def records(text):
    return [(html.unescape(url), html.unescape(re.sub('<[^>]+>', '', name)).strip())
            for url, name in re.findall(
                r'<h3 class="bodega--title"><a href="([^"]+)"[^>]*>(.*?)</a></h3>', text, re.S)]


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    first = fetch(0)
    pages = [int(n) for n in re.findall(r'page=(\d+)', first)]
    assert pages, 'Pagination missing; do not claim full directory coverage'
    last = max(pages)
    entries = {}
    for page in range(last + 1):
        rows = records(fetch(page))
        assert rows, f'Empty page {page}'
        for path, name in rows:
            assert path not in entries, f'Duplicate record across pages: {path}'
            entries[path] = {'name': name, 'source': BASE + path, 'source_type': 'official'}
    settings = [json.loads(s) for s in re.findall(
        r'<script[^>]*type="application/json"[^>]*>(.*?)</script>', first, re.S)]
    maps = next(s['leaflet'] for s in settings if 'leaflet' in s)
    features = next(iter(maps.values()))['features']
    for feature in features:
        match = re.search(r'<a href="([^"]+)"', feature['label'])
        assert match, 'Unidentified map marker'
        path = html.unescape(match[1])
        assert path in entries, f'Marker missing from directory: {path}'
        lon, lat = feature['lon'], feature['lat']
        assert -180 <= lon <= 180 and -90 <= lat <= 90
        assert 'coordinates' not in entries[path], f'Duplicate marker: {path}'
        entries[path]['coordinates'] = [lon, lat]
        entries[path]['coord_evidence'] = {
            'source': SOURCE, 'type': 'official_directory_marker',
            'scope': 'winery location; not a vineyard boundary or ownership assertion',
        }
    result = {
        'collected_at': datetime.now(timezone.utc).isoformat(),
        'source': SOURCE, 'status': 'research-only-not-integrated',
        'pages': last + 1, 'entries': len(entries), 'with_coordinates': len(features),
        'limitations': ['Directory entries may represent legal entities or facilities, not unique brands.',
                       'Official map markers have not been individually cross-checked against winery GPS.',
                       'Cached source files are a snapshot, not a live registration count.'],
        'producers': list(entries.values()),
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({k: v for k, v in result.items() if k != 'producers'}, ensure_ascii=False))


if __name__ == '__main__':
    main()

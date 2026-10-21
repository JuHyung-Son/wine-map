#!/usr/bin/env python3
"""Import every entry from the public DOQ directory; exact unique GIS matches only.

Requires a user-approved GIS snapshot at .data/raw/priorat/storehouse.json.
No contact, owner, or private membership fields are imported.
"""
from concurrent.futures import ThreadPoolExecutor
import html
import json
import re
import unicodedata
import urllib.request
from pathlib import Path

BASE = 'https://www.doqpriorat.org/en/wineries/'

def normalize(s):
    s = re.sub(r'(?i)[, ]+(?:s\.?l\.?u?\.?|s\.?a\.?|s\.?c\.?p\.?|s\.?c\.?c\.?l\.?|c\.?b\.?)$', '', s).strip()
    return ''.join(c for c in unicodedata.normalize('NFKD', s).casefold() if c.isalnum() and not unicodedata.combining(c))

def parse_directory(raw):
    pattern = r'<div class="doq-tit"><a href="([^"]+)">(.*?)</a></div><div class="doq-vila">(.*?)</div>'
    return [(url, html.unescape(re.sub('<[^>]+>', '', name)).strip(), html.unescape(village).strip()) for url, name, village in re.findall(pattern, raw)]

def parse_directory_marker(raw):
    # The DOQ detail page explicitly assigns this position to the winery marker.
    # A map viewport center alone is not location evidence.
    marker = re.search(r'new google\.maps\.Marker\(\{\s*position: (mapcenter_doq_celler_\d+),', raw)
    if not marker or not re.search(re.escape(marker[1]) + r' = new google\.maps\.LatLng\(lat, lon\)', raw):
        return None
    lat = re.search(r'var lat = ([-\d.]+);', raw)
    lon = re.search(r'var lon = ([-\d.]+);', raw)
    if not lat or not lon:
        return None
    coords = [float(lon[1]), float(lat[1])]
    if not (.6 < coords[0] < 1 and 41 < coords[1] < 41.4):
        raise ValueError('Invalid official directory marker')
    return coords

def main():
    folder = Path('.data/raw/priorat/directory'); folder.mkdir(parents=True, exist_ok=True)
    first = folder / '1.html'
    if not first.exists(): first.write_bytes(urllib.request.urlopen(BASE, timeout=60).read())
    pages = sorted({1} | {int(n) for n in re.findall(r'/en/wineries/page/(\d+)', first.read_text())})
    rows = []
    for page in pages:
        path = folder / f'{page}.html'
        if not path.exists(): path.write_bytes(urllib.request.urlopen(BASE + f'page/{page}/', timeout=60).read())
        entries = parse_directory(path.read_text())
        if not entries: raise ValueError(f'Empty directory page {page}')
        rows.extend(entries)
    if len({u for u, _, _ in rows}) != len(rows): raise ValueError('Duplicate directory entries')
    def fetch_detail(row):
        url = row[0]; path = folder / (url.rstrip('/').split('/')[-1] + '.html')
        if not path.exists(): path.write_bytes(urllib.request.urlopen(url, timeout=60).read())
    with ThreadPoolExecutor(max_workers=2) as pool: list(pool.map(fetch_detail, rows))
    gis = json.loads(Path('.data/raw/priorat/storehouse.json').read_text())['features']
    matches = {}
    for f in gis: matches.setdefault(normalize(f['properties']['name']), []).append(f)
    path = Path('content/producers.json'); content = json.loads(path.read_text())
    existing = {normalize(p['name']): p for p in content if p['region'] == 'priorat'}
    mapped, missing, directory_mapped = [], [], []
    for url, name, village in rows:
        p = existing.get(normalize(name))
        if p is None:
            p = dict(id='priorat-' + url.rstrip('/').split('/')[-1], region='priorat', kind='winery', name=name, village=village, site='', sources=[], accessed='2026-10-21', wines=[])
            content.append(p)
        detail = (folder / (url.rstrip('/').split('/')[-1] + '.html')).read_text()
        def field(label):
            match = re.search(r'<strong>' + label + r':</strong> (.*?)</div>', detail)
            return html.unescape(re.sub('<[^>]+>', '', match[1])).strip() if match else ''
        address, site = field('Address'), field('Web')
        if address: p['address'] = address
        if site and not p.get('site'): p['site'] = site if site.startswith(('https://', 'http://')) else 'https://' + site
        p['sources'] = list(dict.fromkeys(p['sources'] + [url]))
        candidates = matches.get(normalize(name), [])
        if len(candidates) == 1:
            f = candidates[0]; coords = f['geometry']['coordinates']
            if f['geometry']['type'] != 'Point' or not (.6 < coords[0] < 1 and 41 < coords[1] < 41.4): raise ValueError('Invalid winery coordinates')
            p.update(lonlat=coords, coord_src='doq-priorat', coord_evidence=f"https://gis2.moval.es/doqpriorat/visor/ · Public winery point; unique normalized name match (accents, punctuation and legal company suffixes removed) with {url}; checked 2026-10-21. Not vineyard or ownership geometry.")
            if not p.get('address'): p['address'] = f['properties'].get('street', '')
            mapped.append(name)
        elif not p.get('lonlat') or p.get('coord_src') == 'doq-directory-google-marker':
            coords = parse_directory_marker(detail)
            if coords:
                p.update(lonlat=coords, coord_src='doq-directory-google-marker', coord_evidence=f"{url} · Official DOQ producer detail page explicitly places its Google Maps winery marker at these coordinates; producer identity matched by this directory URL and displayed name/address. Checked 2026-10-21. Publisher-supplied marker, not a Google viewport center or independently surveyed GPS; not verified visitor entrance, vineyard or ownership geometry.")
                directory_mapped.append(name)
            else:
                missing.append(name)
        else:
            mapped.append(name)
    path.write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n')
    report = dict(accessed='2026-10-21', source=BASE, pages=pages, directory_count=len(rows), positioned_count=len(mapped)+len(directory_mapped), gis_positioned_count=len(mapped), directory_google_marker_count=len(directory_mapped), directory_google_marker_producers=directory_mapped, unmatched=missing, scope='All entries in the public winery directory snapshot; not every wine, vineyard owner, or GIS facility.', gis_usage='user-approved; not a verified open license')
    Path('docs/priorat-producers-2026-10-21.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(report, ensure_ascii=False))

if __name__ == '__main__': main()

"""Link Burgundy directory producers to the appellations they list with the BIVB.

Each BIVB producer page (https://www.vins-bourgogne.fr/...) has a section
"Liste des appellations produites par le domaine": appellation and colour,
declared by the producer. This tool reads cached copies of those pages,
keeps the label as published, and links a label to a map place only when it
names exactly one place in the climats index. It never creates cuvées,
vineyard holdings or ownership. Only producers without catalogued wines get
the list. Writes an inventory; --apply also writes content/producers.json.

  python3 scripts/import_burgundy_produced.py --pages .tmp/bivb-pages --accessed 2026-11-30 [--fetch] [--apply]

--fetch downloads the missing pages first (3 at a time, read-only GETs).
"""
import argparse
import concurrent.futures
import hashlib
import html
import json
import re
import time
import urllib.request
import unicodedata
from pathlib import Path

DEFAULT_INVENTORY = Path('docs/burgundy-produced-appellations-2026-11-30.json')
SECTION = 'Liste des appellations produites par le domaine'
# Reviewed spelling differences between BIVB labels and the INAO index, one
# place each. Not fuzzy matching: anything else stays unlinked.
SPELLING = {
    'bourgogne cote du couchois': 'bourgogne-cotes-du-couchois',
    'beaune premier cru les cent vignes': 'beaune-premier-cru-les-cents-vignes',
    'vosne romanee premier cru les petits monts': 'vosne-romanee-premier-cru-les-petis-monts',
    'bienvenue batard montrachet': 'bienvenues-batard-montrachet',
}
COLOURS = {'vin rouge': 'rouge', 'vin blanc': 'blanc', 'vin rosé': 'rose', 'vin rose': 'rose'}


def norm(s):
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn').lower()
    s = re.sub(r"[-'’.,«»\"“”()]", ' ', s)
    return ' '.join(s.split())


def page_path(pages, url):
    return pages / (hashlib.sha1(url.encode()).hexdigest() + '.html')


def fetch(pages, urls):
    pages.mkdir(parents=True, exist_ok=True)
    def get(url):
        f = page_path(pages, url)
        if f.exists() and f.stat().st_size > 5000:
            return True
        for attempt in range(3):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (WineGIS data check)'})
                f.write_bytes(urllib.request.urlopen(req, timeout=30).read())
                time.sleep(0.4)
                return True
            except OSError:
                time.sleep(2 * (attempt + 1))
        return False
    with concurrent.futures.ThreadPoolExecutor(3) as ex:
        return sum(not ok for ok in ex.map(get, urls))


def parse_page(text):
    """The (label, colour word) pairs of the appellation list, in page order; None if the page has no list."""
    i = text.find(SECTION)
    if i < 0:
        return None
    j = text.find('</ul>', text.find('id="appellations"', i))
    block = text[i:j]
    out = []
    for title in re.findall(r'<a [^>]*title="([^"]+)"', block):
        title = html.unescape(title).strip()
        m = re.fullmatch(r'(.+?)\s*\(([^()]+)\)', title)
        label, kind = (m.group(1).strip(), m.group(2).strip()) if m else (title, '')
        out.append((label, kind))
    return out


def place_keys(entries):
    """Folded name -> climat ids. Bare premier-cru climat names are ambiguous and left out."""
    keys = {}
    def add(k, e):
        if k:
            keys.setdefault(norm(k), set()).add(e['id'])
    for e in entries:
        named_climat = e['grade'] == 'premier' and e['kind'] == 'denom'
        if not named_climat:
            add(e['name'], e)
            for a in e.get('aliases') or []:
                add(a, e)
        add(e['official'], e)
        for part in e['official'].split(' ou '):
            add(part, e)
        if e.get('climat'):
            add(f"{e['app']} {e['climat']}", e)
            if e['grade'] == 'premier':
                add(f"{e['app']} premier cru {e['climat']}", e)
    return keys


def match(label, keys):
    k = norm(re.sub(r'\s+1ER CRU\b', ' premier cru', label, flags=re.I))
    if k in SPELLING:
        return 'climat:' + SPELLING[k], None
    ids = keys.get(k, set())
    if not ids and re.search(r' / | ou ', label):
        # "COTEAUX BOURGUIGNONS / BOURGOGNE GRAND ORDINAIRE": every name the same place
        parts = [keys.get(norm(x), set()) for x in re.split(r' / | ou ', label)]
        ids = set.union(*parts) if all(len(x) == 1 for x in parts) else set()
    if len(ids) == 1:
        return 'climat:' + next(iter(ids)), None
    return None, 'ambiguous' if ids else 'no map place'


def build(producers, entries, pages, accessed):
    keys = place_keys(entries)
    rows, linked = [], {}
    for p in producers:
        if p['region'] != 'burgundy':
            continue
        urls = [u for u in p['sources'] if u.startswith('https://www.vins-bourgogne.fr/')]
        if not urls:
            continue
        url = urls[0]
        row = {'producer_id': p['id'], 'source_url': url, 'has_wines': bool(p['wines'])}
        f = page_path(pages, url)
        if not f.exists():
            row['status'] = 'not fetched'
            rows.append(row)
            continue
        listed = parse_page(f.read_text(encoding='utf-8', errors='replace'))
        if listed is None:
            row['status'] = 'no appellation list'
            rows.append(row)
            continue
        items, seen = [], set()
        for label, kind in listed:
            colour = COLOURS.get(kind.lower(), 'unknown')
            if (label, colour) in seen:
                continue
            seen.add((label, colour))
            place, why = match(label, keys)
            item = {'label': label, 'colour': colour, 'listed_as': kind}
            if place:
                item['place'] = place
            else:
                item['unlinked'] = why
            items.append(item)
        row['status'] = 'listed' if items else 'empty list'
        row['items'] = items
        rows.append(row)
        if items and not p['wines']:
            linked[p['id']] = {'source_url': url, 'accessed': accessed,
                               'items': [{k: v for k, v in it.items() if k in ('label', 'colour', 'place')} for it in items]}
    return rows, linked


def apply(producers, linked):
    out = []
    for p in producers:
        p = dict(p)
        if p['id'] in linked:
            assert p['region'] == 'burgundy' and not p['wines'], p['id']
            p['produced'] = linked[p['id']]
        out.append(p)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--pages', type=Path, required=True)
    ap.add_argument('--accessed', required=True)
    ap.add_argument('--producers', type=Path, default=Path('content/producers.json'))
    ap.add_argument('--climats', type=Path, default=Path('.data/build/climats.json'))
    ap.add_argument('--inventory', type=Path, default=DEFAULT_INVENTORY)
    ap.add_argument('--fetch', action='store_true')
    ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()
    producers = json.loads(a.producers.read_text())
    if a.fetch:
        urls = sorted({bivb[0] for p in producers if p['region'] == 'burgundy'
                       for bivb in [[u for u in p['sources'] if u.startswith('https://www.vins-bourgogne.fr/')]] if bivb})
        print(json.dumps({'fetch_failed': fetch(a.pages, urls)}))
    entries = json.loads(a.climats.read_text())['entries']
    rows, linked = build(producers, entries, a.pages, a.accessed)
    items = [it for r in rows for it in r.get('items', []) if not r['has_wines']]
    summary = {
        'burgundy_producers': sum(p['region'] == 'burgundy' for p in producers),
        'checked_pages': len(rows),
        'status': {s: sum(r['status'] == s for r in rows) for s in sorted({r['status'] for r in rows})},
        'producers_without_wines_given_list': len(linked),
        'items': len(items),
        'items_linked_to_place': sum('place' in it for it in items),
        'unlinked_reasons': {w: sum(it.get('unlinked') == w for it in items) for w in ('ambiguous', 'no map place')},
    }
    inventory = {
        'checked_at': a.accessed,
        'source': 'BIVB producer pages, section "Liste des appellations produites par le domaine"',
        'meaning': 'Appellations and colours the producer lists with the BIVB. Not cuvée names, vintages, '
                   'current availability, vineyard holdings or ownership.',
        'summary': summary,
        # applied items live in producers.json; keep counts and the labels left unlinked
        'records': [{**{k: v for k, v in r.items() if k != 'items'},
                     **({'items': len(r['items']), 'unlinked': [f"{it['label']} ({it['listed_as']})" for it in r['items'] if 'unlinked' in it]}
                        if 'items' in r else {})} for r in rows],
    }
    a.inventory.write_text(json.dumps(inventory, ensure_ascii=False, indent=1) + '\n')
    print(json.dumps(summary, ensure_ascii=False))
    if a.apply:
        a.producers.write_text(json.dumps(apply(producers, linked), ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()

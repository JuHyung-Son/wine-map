"""Link Burgundy wine names to climats and cadastral lieux-dits.

Reads producers.json and an existing climats index (pipeline climats.json or
the public /api/climats document). A lieux-dits index is optional:
[{id, name, main}] as served on each climat. The matcher normalises accents,
hyphens and articles, and uses the village named on the wine or its current
appellation to disambiguate. It writes a place only when one reading is
confident. Ambiguous names are counted and left unchanged.

  python3 scripts/link_burgundy_wine_climats.py \
    --climats .tmp/climats.json --lieux .tmp/lieuxdits-index.json \
    --report docs/burgundy-wine-climat-link-report-2026-12-13.json [--apply]

--apply adds vineyard references (or an appellation when the wine had none).
It does not replace an appellation that is already set.
"""
import argparse
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

from import_burgundy_produced import SPELLING, norm

ARTICLES = {'le', 'la', 'les', 'l'}
# Words that sit beside a place name and are not part of it.
NOISE = {'monopole', 'vieilles', 'vieille', 'vigne', 'vignes', 'village', 'villages'}
# Reviewed one-to-one spellings already used for BIVB labels. The value is a climat id.
SAMPLE_LIMIT = 25


def tokens(s):
    out = []
    for t in norm(s).split():
        if t in {'1ere', '1ers', '1err'}:
            t = '1er'
        elif t == 'st':
            t = 'saint'
        elif t == 'ste':
            t = 'sainte'
        out.append(t)
    return out


def significant(toks):
    return [t for t in toks if t not in ARTICLES]


def strip_grade(toks):
    """Drop premier/1er/grand + cru bigrams. Return the grade that was present."""
    out, grade = [], ''
    i = 0
    while i < len(toks):
        t = toks[i]
        nxt = toks[i + 1] if i + 1 < len(toks) else ''
        if t in {'premier', '1er'} and nxt == 'cru':
            grade = grade or 'premier'
            i += 2
            continue
        if t == 'grand' and nxt == 'cru':
            grade = grade or 'grand'
            i += 2
            continue
        out.append(t)
        i += 1
    return out, grade


def cut_cuvee(toks):
    """A cuvée title after 'cuvee' is the producer's name, not a climat."""
    if 'cuvee' in toks:
        return toks[:toks.index('cuvee')]
    return toks


def prepare_label(name):
    toks = cut_cuvee(tokens(name))
    toks = [t for t in toks if t not in NOISE and not re.fullmatch(r'(19|20)\d\d', t)]
    return strip_grade(toks)


def spans(hay, needle):
    n = len(needle)
    if n == 0 or n > len(hay):
        return []
    return [i for i in range(len(hay) - n + 1) if hay[i:i + n] == needle]


class Index:
    def __init__(self, entries, lieux):
        self.by_id = {e['id']: e for e in entries}
        self.villages = sorted({e['village'] for e in entries if e.get('village')}, key=len, reverse=True)
        self.village_toks = [(tokens(v), v) for v in self.villages]
        self.needles = []  # (entry or lieu, kind, full, sig, distinctive)
        self._add_climats(entries)
        self._add_spellings()
        self._add_lieux(lieux or [])
        self._mark_distinctive()

    def _add(self, item, kind, phrases):
        expanded = []
        for phrase in phrases:
            if not phrase:
                continue
            parts = re.split(r'\s+ou\s+', phrase, flags=re.I)
            expanded.extend(parts or [phrase])
        for phrase in expanded:
            raw = tokens(phrase)
            full, grade = strip_grade(raw)
            sig = significant(full)
            if sig:
                self.needles.append({'item': item, 'kind': kind, 'full': full, 'sig': sig, 'needs_grade': grade})

    def _add_climats(self, entries):
        for e in entries:
            if e['kind'] == 'aggregate' or e['grade'] in {'village', 'regional'}:
                continue
            phrases = [e['name'], e.get('official') or '']
            for a in e.get('aliases') or []:
                phrases.append(a)
            if e.get('climat'):
                phrases.append(e['climat'])
                if e.get('village'):
                    phrases.append(f"{e['village']} {e['climat']}")
            # Grand cru appellations and named climats (premier or grand denoms).
            if e['grade'] == 'grand' or e['kind'] == 'denom':
                self._add(e, 'climat', phrases)

    def _add_spellings(self):
        for phrase, cid in SPELLING.items():
            e = self.by_id.get(cid)
            if e and (e['grade'] == 'grand' or e['kind'] == 'denom'):
                self._add(e, 'climat', [phrase])

    def _add_lieux(self, lieux):
        for ld in lieux:
            main = self.by_id.get(ld.get('main'))
            if not main:
                continue
            item = {'id': ld['id'], 'name': ld['name'], 'main': ld['main'], 'village': main.get('village') or '', 'kind': 'lieudit'}
            self._add(item, 'lieudit', [ld['name']])

    def _mark_distinctive(self):
        """A name that is another entry once articles are removed must keep its article."""
        groups = {}
        for n in self.needles:
            groups.setdefault(tuple(n['sig']), []).append(n)
        for group in groups.values():
            ids = {(n['kind'], n['item']['id']) for n in group}
            distinctive = len(ids) > 1
            for n in group:
                n['distinctive'] = distinctive

    def mentioned_villages(self, full):
        found = []
        for toks, name in self.village_toks:
            if spans(full, toks):
                found.append(name)
        # Keep the longest villages; drop a village whose tokens sit inside a longer one.
        keep = []
        for name in found:
            toks = tokens(name)
            if any(name != other and spans(tokens(other), toks) for other in found):
                continue
            keep.append(name)
        return keep


def eligible(needle, grade, app):
    """Premier and grand climats need a grade word or an appellation that already implies it."""
    item, kind = needle['item'], needle['kind']
    if kind == 'lieudit':
        return True
    if item['grade'] == 'premier':
        if grade == 'premier':
            return True
        return bool(app) and (app['id'] == item.get('parent') or app['id'] == item['id'])
    if item['kind'] == 'denom' and item['grade'] == 'grand':
        if grade == 'grand':
            return True
        return bool(app) and (app['id'] == item.get('parent') or app['id'] == item['id'])
    return True  # grand cru appellation: the name itself is the place


def same_context(item, kind, villages, app):
    village = item.get('village') or ''
    if villages:
        if village in villages:
            return True
        # A grand cru appellation written in full is the place even beside its village name.
        return kind == 'climat' and item.get('grade') == 'grand' and item.get('kind') == 'app' and village in villages
    if not app:
        return True
    if app['id'] == item.get('id') or app['id'] == item.get('parent') or app['id'] == item.get('main'):
        return True
    if village and village == app.get('village'):
        return True
    # Regional appellation with no village does not license a Côte d'Or climat.
    return False


def agrees_with_appellation(item, kind, app):
    if not app:
        return True
    if kind == 'lieudit':
        if item['main'] == app['id']:
            return True
        main = item.get('village')
        return bool(main) and main == app.get('village') and app['kind'] in {'app', 'aggregate'}
    if item['id'] == app['id'] or item.get('parent') == app['id']:
        return True
    # A different named climat, or a different Grand Cru appellation, is not a second guess.
    if app.get('kind') == 'denom' and item.get('kind') == 'denom':
        return False
    if app.get('grade') == 'grand' and app.get('kind') == 'app' and item.get('kind') == 'app':
        return False
    if item.get('village') and item['village'] == app.get('village'):
        return item['kind'] == 'denom' or item['grade'] == 'grand'
    return False


def lieu_covers(sig, villages, needle_sig):
    """A lieu-dit link has to name that parcel, not a shorter piece of a longer name."""
    rest = list(sig)
    for village in villages:
        vt = significant(tokens(village))
        for start in spans(rest, vt):
            rest = rest[:start] + rest[start + len(vt):]
            break
    return rest == list(needle_sig)


def specific_place(ref, index):
    if ref.startswith('lieudit:'):
        return True
    if not ref.startswith('climat:'):
        return False
    entry = index.by_id.get(ref.split(':', 1)[1])
    return bool(entry) and (entry['grade'] == 'grand' or entry['kind'] == 'denom')


def is_ancestor(match_id, app, index):
    cur = app
    seen = set()
    while cur and cur.get('id') not in seen:
        seen.add(cur.get('id'))
        parent = index.by_id.get(cur.get('parent') or '')
        if not parent:
            return False
        if parent['id'] == match_id:
            return True
        cur = parent
    return False


def match_wine(name, appellation, vineyards, index):
    """Return status, new place refs, and a short reason. Never guesses between candidates."""
    full, grade = prepare_label(name)
    sig = significant(full)
    app_id = appellation.split(':', 1)[1] if appellation and ':' in appellation else ''
    app = index.by_id.get(app_id) if appellation and appellation.startswith('climat:') else None
    villages = index.mentioned_villages(full)
    existing = set(vineyards or [])
    if appellation:
        existing.add(appellation)

    village_spans = []
    for toks, _name in ((tokens(v), v) for v in villages):
        sv = significant(toks)
        for start in spans(sig, sv):
            village_spans.append((start, start + len(sv)))

    def inside_village(start, length):
        end = start + length
        return any(vs <= start and end <= ve and ve - vs > length for vs, ve in village_spans)

    hits = []
    suppressed = []
    for needle in index.needles:
        length = len(needle['sig'])
        # "Chambertin" inside the village name Gevrey-Chambertin is not the Grand Cru.
        at = [s for s in spans(sig, needle['sig']) if not inside_village(s, length)]
        if not at or (needle['distinctive'] and not spans(full, needle['full'])):
            continue
        item = needle['item']
        start = at[0]
        if needle.get('needs_grade') and grade != needle['needs_grade']:
            continue
        if start and sig[:start] not in [significant(tokens(v)) for v in villages] and sig[start - 1] != 'et':
            # "Mazy-Chambertin" must not fall through to the Chambertin appellation.
            continue
        if not eligible(needle, grade, app):
            if needle['kind'] == 'climat' and item.get('grade') == 'premier':
                suppressed.append(item['id'])
            continue
        if not same_context(item, needle['kind'], villages, app):
            continue
        if not agrees_with_appellation(item, needle['kind'], app):
            continue
        if needle['kind'] == 'lieudit' and not lieu_covers(sig, villages, needle['sig']):
            continue
        if is_ancestor(item['id'], app, index):
            continue
        hits.append({'item': item, 'kind': needle['kind'], 'start': start, 'length': length})

    # A longer name that contains a shorter one wins (Charmes-Chambertin over Chambertin).
    kept = []
    for h in hits:
        end = h['start'] + h['length']
        if any(o is not h and o['start'] <= h['start'] and o['start'] + o['length'] >= end and o['length'] > h['length']
               and (o['item']['id'], o['kind']) != (h['item']['id'], h['kind']) for o in hits):
            continue
        kept.append(h)
    # Prefer a climat over a lieu-dit on the same span.
    pruned = []
    for h in kept:
        if h['kind'] == 'lieudit' and any(
            o['kind'] == 'climat' and o['start'] == h['start'] and o['length'] == h['length'] for o in kept
        ):
            continue
        pruned.append(h)
    # Keep the climat inside an appellation, not the appellation as well.
    pruned = [h for h in pruned if not any(
        o is not h and o['kind'] == 'climat' and is_ancestor(h['item']['id'], o['item'], index) for o in pruned
    )]

    chosen = {}
    for h in pruned:
        key = (h['kind'], h['item']['id'])
        prev = chosen.get(key)
        if not prev or h['length'] > prev['length']:
            chosen[key] = h
    chosen = list(chosen.values())

    # Overlapping different places of equal length are ambiguous.
    ambiguous = []
    for h in chosen:
        end = h['start'] + h['length']
        rivals = [o for o in chosen if o is not h and o['start'] < end and h['start'] < o['start'] + o['length']
                  and (o['kind'], o['item']['id']) != (h['kind'], h['item']['id']) and o['length'] == h['length']]
        if rivals:
            ambiguous.append(h)
    if ambiguous:
        ids = sorted({f"{h['kind']}:{h['item']['id']}" for h in chosen})
        return {'status': 'ambiguous', 'places': [], 'reason': 'overlapping names', 'candidates': ids}

    refs = []
    for h in chosen:
        ref = f"{h['kind']}:{h['item']['id']}"
        if ref not in refs:
            refs.append(ref)
    new = [r for r in refs if r not in existing]
    if new:
        return {'status': 'linked', 'places': new, 'reason': 'unique name', 'candidates': refs}
    if refs or any(specific_place(r, index) for r in existing):
        return {'status': 'already', 'places': [], 'reason': 'already linked', 'candidates': refs}
    shared = sorted(set(suppressed))
    if len(shared) > 1:
        return {'status': 'ambiguous', 'places': [], 'reason': 'shared climat name', 'candidates': [f'climat:{i}' for i in shared]}
    if grade == 'premier' and not villages and not app:
        return {'status': 'unmatched', 'places': [], 'reason': 'premier cru name without a village', 'candidates': []}
    if grade == 'premier':
        return {'status': 'unmatched', 'places': [], 'reason': 'premier cru without a single climat name', 'candidates': []}
    return {'status': 'unmatched', 'places': [], 'reason': 'no single climat or lieu-dit', 'candidates': []}


def classify_producers(producers, index):
    rows = []
    for p in producers:
        if p.get('region') != 'burgundy':
            continue
        for w in p.get('wines') or []:
            hit = match_wine(w.get('name') or '', w.get('appellation') or '', w.get('vineyards') or [], index)
            rows.append({
                'wine_id': w['id'],
                'producer_id': p['id'],
                'name': w.get('name') or '',
                'appellation': w.get('appellation') or '',
                **hit,
            })
    return rows


def apply_links(producers, rows):
    by_wine = {r['wine_id']: r for r in rows if r['status'] == 'linked'}
    changed = 0
    for p in producers:
        if p.get('region') != 'burgundy':
            continue
        for w in p.get('wines') or []:
            hit = by_wine.get(w['id'])
            if not hit:
                continue
            if not w.get('appellation') and len(hit['places']) == 1:
                w['appellation'] = hit['places'][0]
                changed += 1
                continue
            vines = list(w.get('vineyards') or [])
            add = [r for r in hit['places'] if r != w.get('appellation') and r not in vines]
            if not add:
                continue
            w['vineyards'] = vines + add
            changed += 1
    return changed


def summarize(rows, index_meta, lieux_count):
    counts = Counter(r['status'] for r in rows)
    reasons = {status: dict(Counter(r['reason'] for r in rows if r['status'] == status)) for status in counts}

    def sample(status):
        out = []
        for r in rows:
            if r['status'] != status:
                continue
            out.append({k: r[k] for k in ('wine_id', 'name', 'appellation', 'reason', 'places', 'candidates')})
            if len(out) >= SAMPLE_LIMIT:
                break
        return out

    linked = [{k: r[k] for k in ('wine_id', 'producer_id', 'name', 'appellation', 'places')} for r in rows if r['status'] == 'linked']
    return {
        'date': None,
        'source': {
            'climats': index_meta,
            'lieux_dits': lieux_count,
            'licence': 'INAO délimitation parcellaire — Licence Ouverte; cadastre lieux-dits — Etalab Licence Ouverte 2.0',
        },
        'burgundy_wines': len(rows),
        'counts': {
            'linked': counts.get('linked', 0),
            'already': counts.get('already', 0),
            'ambiguous': counts.get('ambiguous', 0),
            'unmatched': counts.get('unmatched', 0),
        },
        'reasons': reasons,
        'note': (
            'linked: a vineyard or, when the wine had no appellation, an appellation reference was added. '
            'already: the wine already named a grand-cru appellation, a named climat, or a lieu-dit. '
            'ambiguous: more than one place fit, and nothing was written. '
            'Area figures are not part of this report.'
        ),
        'linked_by_kind': dict(Counter(ref.split(':', 1)[0] for r in rows if r['status'] == 'linked' for ref in r['places'])),
        'samples': {status: sample(status) for status in ('linked', 'ambiguous', 'unmatched', 'already')},
        'linked': linked,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--producers', type=Path, default=Path('content/producers.json'))
    ap.add_argument('--climats', type=Path, default=Path('.data/build/climats.json'))
    ap.add_argument('--lieux', type=Path, default=None)
    ap.add_argument('--report', type=Path, required=True)
    ap.add_argument('--date', default='2026-12-13')
    ap.add_argument('--apply', action='store_true')
    a = ap.parse_args()
    producers = json.loads(a.producers.read_text())
    climats = json.loads(a.climats.read_text())
    entries = climats['entries'] if isinstance(climats, dict) else climats
    lieux = json.loads(a.lieux.read_text()) if a.lieux else []
    index = Index(entries, lieux)
    rows = classify_producers(producers, index)
    report = summarize(rows, {'source': climats.get('source') if isinstance(climats, dict) else '', 'built': climats.get('built') if isinstance(climats, dict) else '', 'entries': len(entries)}, len(lieux))
    report['date'] = a.date
    if a.apply:
        report['applied'] = apply_links(producers, rows)
        a.producers.write_text(json.dumps(producers, ensure_ascii=False, indent=2) + '\n')
    else:
        report['applied'] = 0
    a.report.parent.mkdir(parents=True, exist_ok=True)
    a.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'counts': report['counts'], 'linked_by_kind': report['linked_by_kind'], 'applied': report['applied']}, ensure_ascii=False))


if __name__ == '__main__':
    main()

# /// script
# dependencies = ["shapely>=2,<3", "pyproj>=3,<4"]
# ///
"""uv run scripts/build_champagne.py [--communes 51029,10317]

Cadastre + IGN mapped vine cover, NOT AOC eligibility. Downloads are cached,
requests bounded to four workers at no more than four requests/second; failed communes stay visible in the manifest.
"""
import argparse, concurrent.futures, datetime, gzip, json, time, threading, unicodedata, urllib.parse, urllib.request
from collections import Counter
from pathlib import Path
from shapely.geometry import shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from pyproj import Transformer

VINTAGE = '2026-09-01'
ROOT = Path('.data/raw/champagne')
OUT = Path('.data/build/champagne')
PROJECT = Transformer.from_crs(4326, 2154, always_xy=True).transform
MIN_SHARE = .5
REQUEST_LOCK = threading.Lock()
LAST_REQUEST = 0.0

def download(url, path):
    if path.exists():
        return json.loads(gzip.decompress(path.read_bytes()))
    for attempt in range(3):
        try:
            global LAST_REQUEST
            with REQUEST_LOCK:
                time.sleep(max(0, .25 - (time.monotonic() - LAST_REQUEST)))
                LAST_REQUEST = time.monotonic()
            with urllib.request.urlopen(url, timeout=120) as r:
                raw = r.read()
            if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
            data = json.loads(raw)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(gzip.compress(raw))
            time.sleep(.4)
            return data
        except Exception:
            if attempt == 2: raise
            time.sleep(2 ** attempt)

def cadastre(code, layer):
    url = f'https://cadastre.data.gouv.fr/data/etalab-cadastre/{VINTAGE}/geojson/communes/{code[:2]}/{code}/cadastre-{code}-{layer}.json.gz'
    return download(url, ROOT / code / f'{VINTAGE}-{layer}.json.gz')

def vines(code, bounds):
    result = []
    start = 0
    while True:
        params = dict(service='WFS', version='2.0.0', request='GetFeature', typenames='BDTOPO_V3:zone_de_vegetation', outputFormat='application/json', srsName='EPSG:4326', count=1000, startIndex=start, sortBy='cleabs',
                      cql_filter="nature='Vigne' AND BBOX(geometrie,"+','.join(map(str,bounds))+",'CRS:84')")
        # Filter on the documented geometrie field; keep stable ordering across pages.
        page = download('https://data.geopf.fr/wfs/ows?'+urllib.parse.urlencode(params), ROOT / code / f'vignes-{start}.json.gz')
        fs = page['features']
        result.extend(f for f in fs if f['properties'].get('nature') == 'Vigne')
        start += len(fs)
        if len(fs) < 1000 or start >= int(page.get('numberMatched', start+1)): break
        if start > 200000: raise ValueError('unexpected WFS pagination')
    return result

def eligible(geom, vegetation):
    """Screen by majority vine-cover overlap; retain the original cadastre geometry."""
    return geom.intersection(vegetation).area / geom.area if geom.area else 0

def add_lieux(data, code):
    by_name = {}
    for f in data['features']:
        for name in f['properties']['lieux']:
            by_name.setdefault(name, []).append(f)
    labels, areas = [], []
    features = cadastre(code, 'lieux_dits')['features']
    def place_id(f):
        name = unicodedata.normalize('NFKD', f['properties'].get('nom', '').lower())
        return code + '-' + '-'.join(''.join(c for c in name if not unicodedata.combining(c)).split())
    ids = Counter(map(place_id, features))
    for i, f in enumerate(features):
        name = f['properties'].get('nom', '')
        candidates = by_name.get(name, [])
        if not candidates:
            continue
        geom = shape(f['geometry'])
        if geom.geom_type not in ('Polygon', 'MultiPolygon') or geom.is_empty or not geom.is_valid:
            continue
        matches = [(p, shape(p['geometry']).intersection(geom).area) for p in candidates]
        parcel, area = max(matches, key=lambda item: item[1])
        if area <= 0:
            continue
        # Anchor inside the named area AND a mapped vine parcel, never its bbox.
        anchor = shape(parcel['geometry']).intersection(geom).representative_point()
        id = place_id(f)
        # Homonyms within a commune render separately but must not be linked to wine.
        key = id if ids[id] == 1 else f'{id}~{i}'
        props = dict(id=key, name=' '.join(name.split()), commune=code, bbox=geom.bounds)
        areas.append(dict(type='Feature', properties=props, geometry=f['geometry']))
        labels.append(dict(type='Feature', properties=dict(**props, parcel_id=parcel['properties']['id']),
            geometry=dict(type='Point',coordinates=[anchor.x,anchor.y])))
    data['lieux'] = dict(type='FeatureCollection',features=labels)
    data['lieu_areas'] = dict(type='FeatureCollection',features=areas)
    return data

def refresh_labels(c):
    path = OUT / (c['id']+'.json')
    data = add_lieux(json.loads(path.read_text()), c['id'])
    raw = json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    tmp = path.with_suffix('.tmp'); tmp.write_bytes(raw); tmp.replace(path)
    zipped = path.with_suffix('.json.gz')
    tmp = zipped.with_suffix('.tmp'); tmp.write_bytes(gzip.compress(raw)); tmp.replace(zipped)
    write_lieu_index(c['id'], data)
    return len(data['lieux']['features'])

def write_lieu_index(code, data):
    path = OUT / f'{code}.lieux.json'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps([f['properties'] for f in data['lieu_areas']['features']], ensure_ascii=False, separators=(',', ':')))
    tmp.replace(path)

def build(c):
    code = c['id']
    target = OUT / f'{code}.json'
    try:
        meta = OUT / f'{code}.meta.json'
        parcels = cadastre(code, 'parcelles')['features']
        lieux = cadastre(code, 'lieux_dits')['features']
        bs = [shape(f['geometry']).bounds for f in parcels]
        bounds = [min(b[0] for b in bs),min(b[1] for b in bs),max(b[2] for b in bs),max(b[3] for b in bs)]
        vs = vines(code, bounds)
        vg = [transform(PROJECT, shape(f['geometry'])) for f in vs]
        vt = STRtree(vg)
        lg = [transform(PROJECT, shape(f['geometry'])) for f in lieux]
        lt = STRtree(lg)
        fs = []
        invalid = []
        for f in parcels:
            original = shape(f['geometry'])
            g = transform(PROJECT, original)
            if not g.is_valid:
                invalid.append(f['properties']['id'])
                continue
            vi = vt.query(g, predicate='intersects')
            if not len(vi): continue
            share = eligible(g, unary_union([vg[int(i)] for i in vi]))
            if share < MIN_SHARE: continue
            p = f['properties']
            names = sorted(set(lieux[int(i)]['properties'].get('nom','') for i in lt.query(g) if g.intersection(lg[int(i)]).area > g.area * .05) - {''})
            matches = [vs[int(i)]['properties'] for i in vi if g.intersection(vg[int(i)]).area > 0]
            props = dict(id=p['id'], name=f"{p['section']} {p['numero']}", commune=code, commune_name=c['name'], lieux=names, area_ha=g.area/10000, vine_share=round(share,4), precision_m=sorted(set(x['precision_planimetrique'] for x in matches if isinstance(x.get('precision_planimetrique'),(int,float)))), aoc_status='unverified')
            fs.append(dict(type='Feature', id=p['id'], properties=props, geometry=f['geometry']))
        boxes = [shape(f['geometry']).bounds for f in fs]
        if not boxes: raise ValueError('no cadastral parcel meets the vine-cover filter')
        box = [min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes)]
        fetched = datetime.datetime.fromtimestamp((ROOT/code/'vignes-0.json.gz').stat().st_mtime,datetime.timezone.utc).date().isoformat()
        data = dict(type='FeatureCollection', features=fs, vegetation=dict(type='FeatureCollection',features=vs), cadastre_date=VINTAGE, vegetation_accessed=fetched)
        add_lieux(data, code)
        tmp = target.with_suffix('.tmp'); tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))); tmp.replace(target)
        target.with_suffix('.json.gz').write_bytes(gzip.compress(target.read_bytes()))
        write_lieu_index(code, data)
        print(code,c['name'],len(fs),'parcels',flush=True)
        result = dict(**c, status='ready', count=len(fs), excluded_invalid=invalid, bbox=box, vegetation_accessed=fetched)
        meta.write_text(json.dumps(result,ensure_ascii=False))
        return result
    except Exception as e:
        print(code,'ERROR',str(e),flush=True)
        return dict(**c,status='unavailable',error=str(e))

def commune_boundary(c):
    features = cadastre(c['id'], 'communes')['features']
    matches = [f for f in features if f['properties']['id'] == c['id']]
    if len(matches) != 1:
        raise ValueError(f"expected one commune boundary: {c['id']}")
    f = matches[0]
    if f['geometry']['type'] not in ('Polygon', 'MultiPolygon'):
        raise ValueError(f"invalid commune geometry: {c['id']}")
    return dict(type='Feature', properties=dict(id=c['id'], name=c['name']), geometry=f['geometry'])

def add_boundaries(manifest):
    ready = [c for c in manifest['communes'] if c['status'] == 'ready']
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        features = list(pool.map(commune_boundary, ready))
    manifest['boundaries'] = dict(type='FeatureCollection', features=features)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--communes')
    p.add_argument('--labels-only', action='store_true', help='Refresh named-place labels and boundaries in existing parcel files')
    p.add_argument('--boundaries-only', action='store_true', help='Add commune outlines to the existing parcel manifest')
    args=p.parse_args()
    if args.labels_only:
        manifest=json.loads((OUT/'index.json').read_text())
        cs=[c for c in manifest['communes'] if c['status']=='ready']
        if args.communes:
            ids = set(args.communes.split(','))
            cs = [c for c in cs if c['id'] in ids]
            if {c['id'] for c in cs} != ids:
                p.error('--labels-only --communes requires available communes in the existing manifest')
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            counts=list(pool.map(refresh_labels,cs))
        print('LIEUX',sum(counts),'COMMUNES',len(cs))
        return
    if args.boundaries_only and args.communes:
        p.error('--boundaries-only uses the existing manifest, not --communes')
    OUT.mkdir(parents=True,exist_ok=True)
    if args.boundaries_only:
        manifest=json.loads((OUT/'index.json').read_text())
    else:
        cs=json.loads(Path('content/champagne-communes.json').read_text())['communes']
        if args.communes: cs=[c for c in cs if c['id'] in args.communes.split(',')]
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool: results=list(pool.map(build,cs))
        manifest=dict(cadastre_date=VINTAGE,built=datetime.datetime.now(datetime.timezone.utc).isoformat(),min_vine_share=MIN_SHARE,communes=results)
    add_boundaries(manifest)
    tmp=OUT/'index.tmp'; tmp.write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))); tmp.replace(OUT/'index.json')
    print('READY',len(manifest['boundaries']['features']),'/',len(manifest['communes']))

if __name__=='__main__': main()

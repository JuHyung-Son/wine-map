# /// script
# dependencies = ["shapely==2.1.2"]
# ///
"""Import the vineyard (not winery) polygons published in B Cellars' own map.

The public dataset token is read from the public map at runtime, never saved.
Run with --raw to reproduce an import from a previously downloaded snapshot.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import urllib.request
from datetime import date
from shapely.geometry import shape, mapping

SOURCE = 'https://maps.bcellars.com/'
CATALOG = Path('content/us-vineyards.json')
GEOGRAPHY = Path('content/us-vineyard-geography.geojson')
# Explicit identity checks, not proximity/name-substring matching.
ALIASES = {'Hudson Vineyard': 'named-hudson', 'Kenefick Ranch': 'named-kenefick-vineyard'}

def slug(name):
    return re.sub('[^a-z0-9]+', '-', name.lower()).strip('-')

def import_features(raw, catalog, geography, accessed):
    by_name = {e['name']: e for e in catalog}
    by_id = {e['id']: e for e in catalog}
    # Replacing just this publisher keeps independently curated geography intact.
    features = [f for f in geography.get('features', []) if f['properties'].get('source_url') != SOURCE]
    imported = 0
    for f in raw['features']:
        p = f['properties']
        if p.get('Property') != 'Vineyard':
            continue
        imported += 1
        name = p['Name']
        region = {'Napa Valley': 'napa', 'Sonoma': 'sonoma'}[p['AVA']]
        g = shape(f['geometry'])
        if g.geom_type not in ('Polygon', 'MultiPolygon') or not g.is_valid or g.is_empty:
            raise ValueError('Invalid source geometry: ' + name)
        entry = by_id.get(ALIASES.get(name, '')) or by_name.get(name) or by_name.get(name.removesuffix(' Vineyard'))
        if entry is None:
            entry = {'id': 'named-' + slug(name), 'name': name, 'region': region,
                     'producer': 'B Cellars', 'source': 'official',
                     'source_url': 'https://www.bcellars.com/vineyard-maps/', 'accessed': accessed,
                     'area': p.get('SubAVA', '')}
            catalog.append(entry)
            by_id[entry['id']] = entry
            by_name[name] = entry
        # The publisher explicitly identifies the geographic region in its dataset.
        entry['region'] = region
        gid = 'bcellars-' + str(f['id'])
        if gid not in entry.setdefault('geometry_ids', []):
            entry['geometry_ids'].append(gid)
        anchor = g.representative_point()
        features.append({'type': 'Feature', 'geometry': mapping(g), 'properties': {
            'id': gid, 'name': name, 'region': region, 'source': 'official',
            'source_url': SOURCE, 'accessed': accessed,
            'center': [anchor.x, anchor.y], 'approx': True}})
    if not imported:
        raise ValueError('No vineyard polygons')
    return {'type': 'FeatureCollection', 'features': features}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw', type=Path)
    args = parser.parse_args()
    if args.raw:
        data = args.raw.read_bytes()
    else:
        html = urllib.request.urlopen(SOURCE, timeout=30).read().decode()
        token = re.search(r"accessToken: '([^']+)'", html)[1]
        user = re.search(r"username: '([^']+)'", html)[1]
        dataset = re.search(r"id: '(cl[^']+)'", html)[1]
        # These are publisher-provided data, not coordinates extracted from Google Maps.
        url = f'https://api.mapbox.com/datasets/v1/{user}/{dataset}/features?access_token={token}'
        data = urllib.request.urlopen(url, timeout=30).read()
        raw_path = Path('.data/raw/named-vineyards/bcellars.geojson')
        raw_path.parent.mkdir(parents=True, exist_ok=True)
        raw_path.write_bytes(data)
    catalog = json.loads(CATALOG.read_text())
    geography = json.loads(GEOGRAPHY.read_text()) if GEOGRAPHY.exists() else {}
    result = import_features(json.loads(data), catalog, geography, date.today().isoformat())
    GEOGRAPHY.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(f"{len(result['features'])} source features; {len(catalog)} named vineyards; sha256 {hashlib.sha256(data).hexdigest()}")

if __name__ == '__main__':
    main()

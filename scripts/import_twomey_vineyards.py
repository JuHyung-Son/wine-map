"""Import Twomey's published vineyard GPS points, not Google place/geocoder data.

The iframe is linked by https://twomey.com/vineyards/. These are the producer's
own numeric records in its public application; no Google Maps API is queried.
"""
import argparse
from datetime import date
import json
from pathlib import Path
import re
import urllib.parse
import urllib.request

MAP = 'https://offset-react-gmaps.vercel.app/'
REGIONS = {'Calistoga Estate Vineyard': 'napa', 'Oakville Estate Vineyard': 'napa',
           'Healdsburg Estate Vineyard': 'sonoma', 'Hirsch Vineyard': 'sonoma',
           'Last Stop': 'sonoma', 'Merino Vineyard': 'sonoma', 'Westpin Vineyard': 'sonoma'}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--script', type=Path)
    args = p.parse_args()
    if args.script:
        script = args.script.read_text()
    else:
        html = urllib.request.urlopen(MAP, timeout=30).read().decode()
        src = re.search(r'<script[^>]+src="([^"]+)"', html)[1]
        script = urllib.request.urlopen(urllib.parse.urljoin(MAP, src), timeout=30).read().decode()
    matches = re.findall(r'"([^"{}]+)":\{[^{}]*?lat:([-\d.]+),lng:([-\d.]+),location:"[^"]+",slug:"([^"]+)"', script)
    located = {n: (float(lon), float(lat), slug) for n, lat, lon, slug in matches if n in REGIONS}
    if set(located) != set(REGIONS):
        raise ValueError('Publisher map changed; inspect the source before importing')
    cp = Path('content/us-vineyards.json')
    gp = Path('content/us-vineyard-geography.geojson')
    catalog, geo = json.loads(cp.read_text()), json.loads(gp.read_text())
    today = date.today().isoformat()
    for name, (lon, lat, slug) in located.items():
        key = slug.rsplit('/', 1)[-1]
        eid, gid = 'named-' + key, 'twomey-' + key
        source = 'https://twomey.com/vineyards/' + slug + '/'
        e = next((e for e in catalog if e['id'] == eid), None)
        if e is None:
            e = {'id': eid, 'name': name, 'region': REGIONS[name], 'producer': 'Twomey',
                 'source': 'official', 'source_url': source, 'accessed': today}
            catalog.append(e)
        if name == 'Hirsch Vineyard':
            e.update(producer='Hirsch Vineyards', source_url='https://hirschvineyards.com/vineyards/', area='Fort Ross-Seaview')
            e['additional_sources'] = [source, 'https://twomey.com/vineyards/']
        if gid not in e.setdefault('geometry_ids', []): e['geometry_ids'].append(gid)
        geo['features'] = [f for f in geo['features'] if f['properties']['id'] != gid]
        geo['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lon, lat]},
            'properties': {'id': gid, 'name': name, 'region': REGIONS[name], 'source': 'official',
                           'source_url': source, 'coord_evidence': 'https://twomey.com/vineyards/',
                           'accessed': today, 'location_kind': 'point'}})
    cp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    gp.write_text(json.dumps(geo, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(located)} producer-published vineyard GPS points')

if __name__ == '__main__': main()

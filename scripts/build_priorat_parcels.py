#!/usr/bin/env python3
"""Convert approved DOQ GIS parcels into the shared viewport vineyard dataset.

GIS name is a registration code, not a vineyard name. Never expose it as a name
or infer a producer from partner IDs, proximity, or locality names.
"""
import argparse
import json
from pathlib import Path

SOURCE = 'https://gis2.moval.es/doqpriorat/visor/'

def convert(raw, accessed, localities=None):
    locality_ids = {}
    if localities is not None:
        for f in localities["features"]:
            p = f["properties"]
            if p["name"] in locality_ids: raise ValueError("Ambiguous paratge name")
            locality_ids[p["name"]] = "priorat-paratge-" + p["gid"]
    features = []
    seen = set()
    for row in raw['features']:
        p, g = row['properties'], row['geometry']
        identity = 'priorat-parcel-' + p['gid']
        if identity in seen or not p['gid'].isdigit(): raise ValueError('Duplicate or invalid parcel ID')
        seen.add(identity)
        if g['type'] not in ('Polygon', 'MultiPolygon'): raise ValueError('Expected polygon')
        polygons = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
        points = []
        for poly in polygons:
            for ring in poly:
                if len(ring) < 4 or ring[0] != ring[-1]: raise ValueError('Invalid ring')
                for x, y in ring:
                    if not (.6 < x < 1 and 41 < y < 41.4): raise ValueError('Invalid coordinates')
                    points.append((x, y))
        if not points: raise ValueError('Empty geometry')
        bbox = [min(x for x,y in points), min(y for x,y in points), max(x for x,y in points), max(y for x,y in points)]
        props = dict(min_display_zoom=15, id=identity, name='', region='priorat', source='doq-priorat', source_url=SOURCE, accessed=accessed, bbox=bbox, area=p.get('rural_lo', ''), village=p.get('county', ''))
        if localities is not None:
            if props['area'] not in locality_ids: raise ValueError('Unmatched parcel locality: ' + props['area'])
            props['locality_id'] = locality_ids[props['area']]
        features.append(dict(type='Feature', properties=props, geometry=g))
    return dict(type='FeatureCollection', features=features, source_url=SOURCE, accessed=accessed, usage='user-approved', boundary_kind='GIS viticultural parcels; not certified vineyard names, ownership, or official registered area')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, default=Path('.data/raw/priorat/parcel.json'))
    parser.add_argument('--output', type=Path, default=Path('.data/build/us-vineyards/priorat.geojson'))
    parser.add_argument('--localities', type=Path, default=Path('.data/raw/priorat/rurallocation.json'))
    parser.add_argument('--accessed', required=True)
    args = parser.parse_args()
    result = convert(json.loads(args.input.read_text()), args.accessed, json.loads(args.localities.read_text()))
    if len(result['features']) != 5188: raise ValueError('Review changed source count before rebuilding')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('Validated', len(result['features']), 'parcels')

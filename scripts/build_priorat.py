#!/usr/bin/env python3
"""Convert the 12 DOQ wine villages from GML for WineGIS.

Input: WFS 1.1.0 GetFeature, fes:winevillage, srsName=EPSG:4326.
Usage approved by the user on 2026-10-21; this is not an open-license claim.
"""
import argparse
import json
from pathlib import Path
import xml.etree.ElementTree as ET

NS = {'g': 'http://www.opengis.net/gml', 'f': 'http://www.opengis.net/fes/2.0'}


def convert(raw, accessed):
    tree = ET.fromstring(raw)
    entries, features = [], []
    for row in tree.findall('.//f:winevillage', NS):
        name, identifier = row.findtext('f:name', namespaces=NS), row.findtext('f:id', namespaces=NS)
        if not name or not identifier or not identifier.isdigit():
            raise ValueError('Missing village identity')
        polygons = []
        for polygon in row.findall('.//g:Polygon', NS):
            rings = []
            for ring in polygon.findall('.//g:posList', NS):
                values = list(map(float, ring.text.split()))
                if len(values) % 2:
                    raise ValueError('Invalid coordinate pair')
                # GML 3.1.1 EPSG:4326 uses latitude, longitude.
                points = [[values[i+1], values[i]] for i in range(0, len(values), 2)]
                if len(points) < 4 or points[0] != points[-1] or not all(.6 < x < 1 and 41 < y < 41.4 for x, y in points):
                    raise ValueError('Invalid ring or axis order')
                rings.append(points)
            if not rings:
                raise ValueError('Empty polygon')
            polygons.append(rings)
        if not polygons:
            raise ValueError('Missing geometry')
        identity = 'priorat-village-' + identifier
        entries.append({'id': identity, 'name': name, 'kind': 'village'})
        features.append({'type': 'Feature', 'properties': {'id': identity, 'name': name, 'kind': 'village'},
                         'geometry': {'type': 'MultiPolygon', 'coordinates': polygons}})
    if len(entries) != 12 or len({e['id'] for e in entries}) != 12:
        raise ValueError('Expected 12 unique wine villages')
    return {'entries': entries, 'boundaries': {'type': 'FeatureCollection', 'features': features},
            'accessed': accessed, 'source_url': 'https://gis2.moval.es/doqpriorat/visor/', 'usage': 'user-approved'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--localities', type=Path, default=Path('.data/raw/priorat/rurallocation.json'))
    parser.add_argument('--accessed', required=True)
    parser.add_argument('--output', type=Path, default=Path('.data/build/priorat.json'))
    args = parser.parse_args()
    data = convert(args.input.read_bytes(), args.accessed)
    from build_priorat_parcels import convert as validate_polygons
    localities = json.loads(args.localities.read_text())
    checked = validate_polygons(localities, args.accessed)
    if len(checked['features']) != 469: raise ValueError('Expected 469 paratges')
    for original, feature in zip(localities['features'], checked['features']):
        props = original['properties']
        if not props.get('name'): raise ValueError('Missing paratge name')
        entry = dict(id='priorat-paratge-' + props['gid'], name=props['name'], kind='paratge')
        feature['properties'] = entry.copy()
        data['entries'].append(entry)
        data['boundaries']['features'].append(feature)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, ensure_ascii=False) + '\n')
    print(f'Validated {len(data["entries"])} places; output: {args.output}')

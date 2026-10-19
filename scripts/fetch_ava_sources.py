"""Fetch the 30 established Napa/Willamette AVAs; no DEM downloads or deployment.

Run from the repository root: python3 scripts/fetch_ava_sources.py
Tests: python3 -m unittest discover -s scripts -p 'test_fetch_ava_sources.py'

Scope/CFR names checked against TTB's established AVA list on 2026-10-18.
Keep partial overlaps (Los Carneros, Wild Horse Valley) whole, not clipped.
Copy the validated output to .data/build/ava.geojson for the WineGIS server.
"""

import argparse
import copy
import datetime
import json
import math
from pathlib import Path
import urllib.parse
import urllib.request


LAYER = 'https://services7.arcgis.com/ykuAbKu9MbV93nAe/arcgis/rest/services/AVAs_Production/FeatureServer/0'
LIST_URL = 'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/established-avas'
LICENSE_URL = 'https://catalog.data.gov/dataset/ava-map-explorer'
CATALOG = {
    'napa': {
        'Napa Valley': '9.23', 'Atlas Peak': '9.140', 'Calistoga': '9.209',
        'Chiles Valley': '9.154', 'Coombsville': '9.223',
        'Crystal Springs of Napa Valley': '9.296',
        'Diamond Mountain District': '9.166', 'Howell Mountain': '9.94',
        'Los Carneros': '9.32', 'Mt. Veeder': '9.123',
        'Oak Knoll District of Napa Valley': '9.161', 'Oakville': '9.134',
        'Rutherford': '9.133', 'Spring Mountain District': '9.143',
        'St. Helena': '9.149', 'Stags Leap District': '9.117',
        'Wild Horse Valley': '9.124', 'Yountville': '9.160',
    },
    'willamette': {
        'Willamette Valley': '9.90', 'Chehalem Mountains': '9.205',
        'Dundee Hills': '9.180', 'Eola-Amity Hills': '9.202',
        'Laurelwood District': '9.269', 'Lower Long Tom': '9.281',
        'McMinnville': '9.181', 'Mt. Pisgah Polk County Oregon': '9.284',
        'Ribbon Ridge': '9.182', 'Tualatin Hills': '9.268',
        'Van Duzer Corridor': '9.265', 'Yamhill-Carlton': '9.183',
    },
}
# Only these upstream typos were verified against the official list.
CFR_CORRECTIONS = {'Laurelwood District': '27 CFR 9.9.269', 'Tualatin Hills': '27 CFR 9.9.268'}
WHERE = ("Status='Established' AND (Name IN ('Napa Valley','Willamette Valley') "
         "OR Within LIKE '%Napa Valley%' OR Within LIKE '%Willamette Valley%' "
         "OR Partially_Overlaps LIKE '%Napa Valley%')")


def request_json(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        data = json.load(response)
    if 'error' in data:
        raise ValueError(f'Upstream error: {data["error"]}')
    return data


def validate_geometry(geometry):
    if not isinstance(geometry, dict) or geometry.get('type') not in ('Polygon', 'MultiPolygon'):
        raise ValueError('Expected Polygon or MultiPolygon')
    polygons = geometry.get('coordinates', [])
    if geometry['type'] == 'Polygon':
        polygons = [polygons]
    if not polygons:
        raise ValueError('Empty geometry')
    for polygon in polygons:
        if not polygon:
            raise ValueError('Empty polygon')
        for ring in polygon:
            if len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError('Invalid or unclosed ring')
            for point in ring:
                if len(point) != 2 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in point):
                    raise ValueError('Invalid coordinate')
                # Both target regions are on the US west coast. Detect wrong CRS.
                if not (-125 < point[0] < -121 and 37 < point[1] < 47):
                    raise ValueError('Coordinate outside target regions')


def normalize(collection):
    if collection.get('type') != 'FeatureCollection' or collection.get('exceededTransferLimit'):
        raise ValueError('Expected complete GeoJSON FeatureCollection')
    expected = {name: (region, cfr) for region, names in CATALOG.items() for name, cfr in names.items()}
    seen = set()
    features = []
    for source in collection.get('features', []):
        props = source['properties']
        # Never silently turn pending or historical boundaries into current ones.
        if props.get('Status') != 'Established':
            raise ValueError('Non-established AVA in current query')
        name = props['Name'].strip()
        if name not in expected or name in seen:
            raise ValueError(f'Unexpected or duplicate AVA: {name}')
        region, cfr = expected[name]
        raw_cfr = props['CFR_Section'].strip()
        if raw_cfr != f'27 CFR {cfr}' and raw_cfr != CFR_CORRECTIONS.get(name):
            raise ValueError(f'Unreviewed CFR mismatch: {name}: {raw_cfr}')
        validate_geometry(source.get('geometry'))
        feature = copy.deepcopy(source)
        feature['id'] = f'ava-{cfr.replace(".", "-")}'
        # Preserve upstream fields (including known defects) for auditability.
        feature['properties'].update({
            'id': feature['id'], 'name': name, 'region': region,
            'cfr': cfr,
            'source_url': f'https://www.ecfr.gov/current/title-27/chapter-I/subchapter-A/part-9/section-{cfr}',
            'source_type': 'official',
        })
        features.append(feature)
        seen.add(name)
    if seen != expected.keys():
        raise ValueError(f'Missing AVAs: {sorted(expected.keys() - seen)}')
    return {'type': 'FeatureCollection', 'features': sorted(features, key=lambda f: f['id'])}


def fetch():
    query_url = LAYER + '/query?' + urllib.parse.urlencode({
        'where': WHERE, 'outFields': '*', 'returnGeometry': 'true',
        'outSR': 4326, 'f': 'geojson',
    })
    metadata = request_json(LAYER + '?f=json')
    result = normalize(request_json(query_url))
    result['provenance'] = {
        'source_url': query_url, 'catalog_url': LIST_URL,
        'license': 'CC0-1.0', 'license_url': LICENSE_URL,
        'accessed': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'source_last_edit_ms': metadata.get('editingInfo', {}).get('dataLastEditDate'),
        'output_crs': 'EPSG:4326',
        'modifications': 'TTB outSR=4326; selected established AVAs; normalized names and CFR identifiers; geometry not clipped or simplified.',
        'limitations': 'Informational boundaries only; 27 CFR Part 9 takes precedence. Not vineyard or ownership boundaries. Topology and legal boundary alignment not verified.',
        'known_source_issues': [
            'Napa Valley Contains_ omits Chiles Valley; do not use it as the complete child list.',
            'Los Carneros and Wild Horse Valley only partially overlap Napa Valley.',
            'Laurelwood District and Tualatin Hills CFR typos corrected in cfr; original CFR_Section retained.',
        ],
    }
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=Path('.data/raw/ava/established.geojson'))
    args = parser.parse_args()
    result = fetch()  # Do not replace a previous good file if validation fails.
    args.output.parent.mkdir(parents=True, exist_ok=True)
    part = args.output.with_suffix('.geojson.part')
    part.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False) + '\n')
    part.replace(args.output)
    print(f'{args.output}: {len(result["features"])} established AVAs')


if __name__ == '__main__':
    main()

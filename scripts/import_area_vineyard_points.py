"""Import user-approved search-area candidates without claiming vineyard identity."""
import json
import math
from pathlib import Path


def apply(catalog, geography, report):
    entries = {e['id']: e for e in catalog}
    for row in report['vineyards']:
        entry = entries[row['id']]
        ids = [p['geometry_id'] for p in row['locations']]
        if entry['name'] != row['name'] or not ids or len(set(ids)) != len(ids):
            raise ValueError('Invalid candidate identity')
        if entry.get('geometry_ids') and entry['geometry_ids'] != ids:
            raise ValueError('Preserve existing vineyard geography: ' + row['id'])
        for p in row['locations']:
            lon, lat = p['lonlat']
            if not (-125 < lon < -121 and 37 < lat < 47 and math.isfinite(p['uncertainty_m']) and 10 <= p['uncertainty_m'] <= 10000):
                raise ValueError('Invalid candidate point/radius')
            if not p['source_url'].startswith('https://') or not p['area_basis']:
                raise ValueError('Candidate sources and basis required')
            entry['additional_sources'] = list(dict.fromkeys(entry.get('additional_sources', []) + [p['source_url']] + p['reference_sources']))
            geography['features'] = [f for f in geography['features'] if f['properties']['id'] != p['geometry_id']]
            geography['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': p['lonlat']}, 'properties': {
                'id': p['geometry_id'], 'name': entry['name'], 'region': entry['region'], 'source': 'official',
                'source_url': p['source_url'], 'accessed': report['accessed'], 'location_kind': 'point',
                'location_method': 'area-estimate', 'location_label': p['label'], 'approx': True,
                'uncertainty_m': p['uncertainty_m'], 'area_basis': p['area_basis'],
                'candidate_apns': p['candidate_apns'], 'reference_sources': p['reference_sources']}})
        entry['geometry_ids'] = ids


def main():
    cp, gp = Path('content/us-vineyards.json'), Path('content/us-vineyard-geography.geojson')
    catalog, geo = json.loads(cp.read_text()), json.loads(gp.read_text())
    report = json.loads(Path('docs/us-vineyard-area-estimates-2026-10-20.json').read_text())
    apply(catalog, geo, report)
    cp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    gp.write_text(json.dumps(geo, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{len(report['vineyards'])} candidate vineyards, {sum(len(r['locations']) for r in report['vineyards'])} area points")


if __name__ == '__main__':
    main()

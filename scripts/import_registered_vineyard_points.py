"""Apply reviewed map registrations; never replace independently sourced geometry."""
import json
from pathlib import Path


def apply(catalog, geo, report):
    entries = {e['id']: e for e in catalog}
    for row in report['vineyards']:
        entry = entries[row['id']]
        if entry['name'] != row['name']:
            raise ValueError('Registration identity changed: ' + row['id'])
        lon, lat = row['lonlat']
        if not (-125 < lon < -121 and 37 < lat < 47 and 10 <= row['uncertainty_m'] <= 2000):
            raise ValueError('Invalid registration coordinates/uncertainty')
        gid = 'registered-' + entry['id'].removeprefix('named-')
        if any(g != gid for g in entry.get('geometry_ids', [])):
            raise ValueError('Preserve independently verified geometry: ' + entry['id'])
        entry['geometry_ids'] = [gid]
        entry['additional_sources'] = list(dict.fromkeys(entry.get('additional_sources', []) + [row['source_url']] + row['reference_sources']))
        geo['features'] = [f for f in geo['features'] if f['properties']['id'] != gid]
        geo['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lon, lat]},
            'properties': {'id': gid, 'name': entry['name'], 'region': entry['region'],
                           'source': row.get('source', 'official'), 'source_url': row['source_url'],
                           'accessed': row.get('accessed', report['accessed']), 'location_kind': 'point',
                           'location_method': row.get('location_method', 'map-registration'), 'approx': True,
                           'uncertainty_m': row['uncertainty_m'],
                           'reference_sources': row['reference_sources']}})
    # Different producer names can identify the same physical vineyard.
    for row in report.get('shared_locations', []):
        entry, target = entries[row['id']], entries[row['same_site_as']]
        if entry['name'] != row['name'] or entry['region'] != target['region']:
            raise ValueError('Shared vineyard identity changed')
        ids = target.get('geometry_ids', [])
        if not ids or (entry.get('geometry_ids') and entry['geometry_ids'] != ids):
            raise ValueError('Preserve independently verified shared geometry')
        entry['geometry_ids'] = ids.copy()
        entry['additional_sources'] = list(dict.fromkeys(entry.get('additional_sources', []) + target['additional_sources'] + row['reference_sources']))


def main():
    catalog_path = Path('content/us-vineyards.json')
    geo_path = Path('content/us-vineyard-geography.geojson')
    report = json.loads(Path('docs/us-vineyard-registration-2026-10-20.json').read_text())
    catalog, geo = json.loads(catalog_path.read_text()), json.loads(geo_path.read_text())
    apply(catalog, geo, report)
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    geo_path.write_text(json.dumps(geo, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{len(report['vineyards'])} reviewed estimated vineyard representative points")


if __name__ == '__main__':
    main()

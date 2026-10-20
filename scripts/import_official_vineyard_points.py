"""Apply reviewed, explicitly vineyard-specific publisher coordinates (not venue addresses)."""
import json
from pathlib import Path


def apply(catalog, geography, report):
    entries = {e['id']: e for e in catalog}
    for row in report['vineyards']:
        entry = entries[row['id']]
        lon, lat = row['lonlat']
        if entry['name'] != row['name'] or not (-125 < lon < -121 and 37 < lat < 47):
            raise ValueError('Invalid vineyard identity or coordinates')
        if not row['source_url'].startswith('https://') or not row['coordinate_text']:
            raise ValueError('Explicit publisher coordinate evidence required')
        gid = 'official-point-' + entry['id'].removeprefix('named-')
        if any(g != gid for g in entry.get('geometry_ids', [])):
            raise ValueError('Preserve existing geography')
        entry['geometry_ids'] = [gid]
        entry['additional_sources'] = list(dict.fromkeys(entry.get('additional_sources', []) + [row['source_url']]))
        geography['features'] = [f for f in geography['features'] if f['properties']['id'] != gid]
        geography['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [lon, lat]},
            'properties': {'id': gid, 'name': entry['name'], 'region': entry['region'],
                'source': 'official', 'source_url': row['source_url'], 'coord_evidence': row['source_url'],
                'accessed': report['accessed'], 'location_kind': 'point'}})


def main():
    cp, gp = Path('content/us-vineyards.json'), Path('content/us-vineyard-geography.geojson')
    catalog, geography = json.loads(cp.read_text()), json.loads(gp.read_text())
    report = json.loads(Path('docs/us-vineyard-official-points-2026-10-20.json').read_text())
    apply(catalog, geography, report)
    cp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    gp.write_text(json.dumps(geography, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f"{len(report['vineyards'])} explicit vineyard publisher points")


if __name__ == '__main__':
    main()

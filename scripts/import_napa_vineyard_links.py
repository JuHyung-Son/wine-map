"""Link reviewed county field identities, preserving independent vineyard geometry."""
import json
from pathlib import Path


def apply(catalog, geography, report):
    entries = {e['id']: e for e in catalog}
    fields = {f['properties']['id']: f for f in geography['features']}
    for row in report['vineyards']:
        entry = entries[row['id']]
        if entry['name'] != row['name'] or entry['region'] != 'napa':
            raise ValueError('Vineyard identity changed')
        ids = row['geometry_ids']
        if entry.get('geometry_ids') and entry['geometry_ids'] != ids:
            raise ValueError('Preserve existing independently reviewed geometry')
        for gid, record in zip(ids, row['county_records'], strict=True):
            f = fields[gid]
            if (gid != f"napa-field-{record['objectid_1']}" or
                    f['properties']['source'] != 'napa-county' or
                    record['crop_list'] != 'GRAPE, WINE' or record['is_active'] != 1):
                raise ValueError('Invalid active county wine field')
        entry['geometry_ids'] = ids.copy()
        entry['additional_sources'] = list(dict.fromkeys(entry.get('additional_sources', []) + [row['query_url'], row['name_source']] + row.get('additional_identity_sources', [])))


def main():
    p = Path('content/us-vineyards.json')
    catalog = json.loads(p.read_text())
    geography = json.loads(Path('.data/build/us-vineyards/napa.geojson').read_text())
    report = json.loads(Path('docs/us-vineyard-county-links-2026-10-20.json').read_text())
    apply(catalog, geography, report)
    p.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print(f"{len(report['vineyards'])} reviewed county vineyard identities linked")


if __name__ == '__main__':
    main()

# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Apply the reviewed non-Etna location batch. Never infer a vineyard from a winery.
Run after import_italy_round3.py. Evidence inputs live under .data/raw, not product code.
"""
import hashlib
import json
from pathlib import Path
from shapely.geometry import shape

ROOT = Path('.data/raw/italy/collection/round4')
REVIEW = ROOT / 'reviewed.json'

def read(path):
    return json.loads(Path(path).read_text())

def write(path, data, compact=False):
    Path(path).write_text(json.dumps(data, ensure_ascii=False, indent=None if compact else 2,
                                   separators=(',', ':') if compact else None) + '\n')

def build():
    review = read(REVIEW)
    producers = read('content/producers.json')
    vineyards = read('content/us-vineyards.json')
    geography = read('content/us-vineyard-geography.geojson')
    ps = {p['id']: p for p in producers}
    vs = {v['id']: v for v in vineyards}
    features = {f['properties']['id']: f for f in geography['features']}
    target_producers = {p['id'] for group in ('producers-a', 'producers-b') for p in read(ROOT / group / 'targets.json')}
    target_vineyards = {v['id'] for group in ('vineyards-a', 'vineyards-b') for v in read(ROOT / group / 'targets.json')}
    seen = set()
    for row in review['producers']:
        pid = row['id']
        assert pid in target_producers and pid not in seen
        seen.add(pid)
        p = ps[pid]
        assert p['region'] in ('barolo', 'barbaresco', 'chianti-classico')
        assert row['status'] == 'verified' and row['identity_evidence']
        lon, lat = row['lonlat']
        assert 7 < lon < 13 and 43 < lat < 46
        assert row['coord_evidence'].startswith('https://')
        assert row['coord_src'] in ('google-maps', 'official', 'osm', 'official-directory')
        assert p.get('lonlat') is None or p['lonlat'] == row['lonlat'], (pid, 'would replace a location')
        p.update(lonlat=row['lonlat'], coord_src=row['coord_src'], coord_evidence=row['coord_evidence'])

    seen.clear()
    for row in review['vineyards']:
        vid = row['id']
        assert vid in target_vineyards and vid not in seen
        seen.add(vid)
        v = vs[vid]
        assert v['region'] == 'chianti-classico'
        f = row['feature']
        props = f['properties']
        g = shape(f['geometry'])
        assert g.is_valid and not g.is_empty and g.geom_type in ('Point', 'Polygon', 'MultiPolygon')
        assert 10.8 < g.bounds[0] <= g.bounds[2] < 11.8 and 43 < g.bounds[1] <= g.bounds[3] < 44
        assert props['approx'] and props['source'] == 'official'
        assert props['location_method'] == 'map-registration'
        assert props['meaning'] == 'georeferenced_vineyard_reference'
        assert 10 <= props['uncertainty_m'] <= 2000
        assert props['reference_sources'] and props['source_snapshot'] and props['source_url'].startswith('https://')
        gid = props['id']
        assert gid == 'registered-' + vid.removeprefix('named-')
        assert not v.get('geometry_ids') or v['geometry_ids'] == [gid], (vid, 'would replace existing geometry')
        if gid in features:
            assert features[gid] == f, (gid, 'existing source geometry changed')
        else:
            geography['features'].append(f)
            features[gid] = f
        v['geometry_ids'] = [gid]
        v['note'] = row['note']
        for url in [props['source_url'], *props['reference_sources']]:
            if url != v['source_url'] and url not in v.setdefault('additional_sources', []):
                v['additional_sources'].append(url)
    write('content/producers.json', producers)
    write('content/us-vineyards.json', vineyards)
    write('content/us-vineyard-geography.geojson', geography, compact=True)
    report = {k: val for k, val in review.items() if k != 'vineyards'}
    report['vineyards'] = [{k: val for k, val in row.items() if k != 'feature'} |
                          {'geometry_id': row['feature']['properties']['id'],
                           'geometry_properties': row['feature']['properties'],
                           'geometry_type': row['feature']['geometry']['type'], 'bbox': list(shape(row['feature']['geometry']).bounds)} for row in review['vineyards']]
    report['review_sha256'] = hashlib.sha256(REVIEW.read_bytes()).hexdigest()
    report['counts'] = {'producer_targets': len(target_producers), 'producer_locations_added': len(review['producers']),
                        'producer_locations_unresolved': len(target_producers) - len(review['producers']),
                        'vineyard_targets': len(target_vineyards), 'reference_geometries_added': len(review['vineyards']),
                        'vineyard_reference_polygons_added': sum(r['feature']['geometry']['type'] != 'Point' for r in review['vineyards']),
                        'vineyard_reference_points_added': sum(r['feature']['geometry']['type'] == 'Point' for r in review['vineyards']),
                        'vineyards_without_boundary': len(target_vineyards) - sum(r['feature']['geometry']['type'] != 'Point' for r in review['vineyards']),
                        'vineyards_without_geometry': len(target_vineyards) - len(review['vineyards'])}
    write('docs/italy-round4-import-report.json', report)
    print(json.dumps(report['counts']))

if __name__ == '__main__':
    build()

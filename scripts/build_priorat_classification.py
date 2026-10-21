#!/usr/bin/env python3
"""Prepare collected classifications for the map; do not repair source geometry.
Run with the same uv packages as collect_priorat_classification.py.
"""
import json
import shutil
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import shape

root=Path('.data/build/priorat-classification')
manifest=json.loads(Path('docs/priorat-classification-research-2026-10-21.json').read_text())
raw=json.loads((root/'classified-parcels.geojson').read_text())
entries=[];features=[]
for r in manifest['vineyards']:
    rows=[f for f in raw['features'] if f['properties']['vineyard_id']==r['id']]
    ident='priorat-classified-'+r['id']
    shapes=[shape(f['geometry']) for f in rows]
    bounds=[min(g.bounds[0] for g in shapes),min(g.bounds[1] for g in shapes),max(g.bounds[2] for g in shapes),max(g.bounds[3] for g in shapes)]
    largest=max((g for g in shapes if g.is_valid),key=lambda g:g.area)
    center=largest.representative_point()
    entries.append(dict(id=ident,name=r['name'],kind='classified',level=r['level'],bbox=bounds,center=[center.x,center.y],
        registry_date=r['registry_date'],source_url=r['source_url'],source_pages=r['source_pages'],
        matched=len(r['matched_codes']),total=len(r['registry_codes']),invalid=len(r['invalid_geometry_codes']),
        registered_area_ha=r['registered_area_ha'],gis_area_ha=r['matched_gis_area_ha']))
    for f in rows:
        p=f['properties'];geometry=f['geometry']
        if not p['geometry_valid']:
            polys=[geometry['coordinates']] if geometry['type']=='Polygon' else geometry['coordinates']
            geometry=dict(type='MultiLineString',coordinates=[ring for poly in polys for ring in poly])
        features.append(dict(type='Feature',geometry=geometry,properties=dict(id=ident,name=r['name'],kind='classified',level=r['level'],geometry_valid=p['geometry_valid'])))
assert len(entries)==6 and len(features)==88
transform=Transformer.from_crs(25831,4326,always_xy=True)
rasters=[]
for r in manifest['level_1']['requests']:
    x0,y0,x1,y1=r['bbox'];corners=[transform.transform(x,y) for x,y in [(x0,y1),(x1,y1),(x1,y0),(x0,y0)]]
    shutil.copyfile(r['file'],root/(r['layer']+'.png'))
    rasters.append(dict(id=r['layer'],url='/api/priorat-raster/'+r['layer']+'.png',coordinates=corners))
entries.append(dict(id='priorat-region',name='DOQ Priorat',kind='region',level=1,bbox=[.70,41.13,.93,41.32],center=[.81,41.22],source_url=manifest['classification_source']))
out=dict(entries=entries,boundaries=dict(type='FeatureCollection',features=features),rasters=rasters,
    producer_grade_records=manifest['producer_grade_records'],unresolved_candidates=manifest['unresolved_candidates'])
(root/'display.json').write_text(json.dumps(out,ensure_ascii=False)+'\n')
print('Prepared 7 entries, 68 fills and 20 line-only source geometries; 2 georeferenced raster layers.')

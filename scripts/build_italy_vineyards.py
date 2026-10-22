# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Normalize already collected OSM vineyard landuse into the existing viewport API.
uv run scripts/build_italy_vineyards.py [collection-root]
No legal appellation, cadastral parcel, winery ownership or unnamed vineyard identity inferred.
"""
import json,sys,hashlib
from pathlib import Path
from shapely.geometry import shape
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.data/raw/italy/collection')
regions=('chianti-classico','etna')
seen={};outputs={r:[] for r in regions};hashes={}
for region in regions:
 p=root/'terrain/vineyards'/f'{region}-osm-vineyards.geojson';hashes[region]=hashlib.sha256(p.read_bytes()).hexdigest()
 fc=json.loads(p.read_text())
 assert fc['license']=='ODbL-1.0'
 for f in fc['features']:
  props=f['properties'];id=f"it-osm-{props['osm_type']}-{props['osm_id']}"
  if id in seen:
   assert seen[id]['geometry']==f['geometry'],'conflicting duplicate OSM geometry'
   seen[id]['properties']['collection_regions'].append(region);continue
  g=shape(f['geometry']);assert g.is_valid and not g.is_empty and g.geom_type in ('Polygon','MultiPolygon')
  b=g.bounds;assert 6<=b[0]<b[2]<=19 and 35<=b[1]<b[3]<=48
  point=g.representative_point()
  props.update(id=id,name=props.get('name') or '',region=region,collection_regions=[region],source='osm',accessed=props['checked_at'],center=[point.x,point.y],bbox=list(b),min_display_zoom=12)
  assert props['source_url']==f"https://www.openstreetmap.org/{props['osm_type']}/{props['osm_id']}"
  # region is only the first collection/navigation box, not protected-origin membership.
  f['id']=id;seen[id]=f;outputs[region].append(f)
assert len(seen)==3006,'unexpected collected scope'
report={'checked_at':'2026-10-22','unique_osm_objects':len(seen),'named_objects':sum(bool(f['properties']['name']) for f in seen.values()),'input_sha256':hashes,'regions':{r:len(v) for r,v in outputs.items()},'meaning':'OSM vineyard landuse, not legal appellation or cadastral/ownership boundaries','license':'ODbL-1.0'}
for region,features in outputs.items():
 p=Path('.data/build/us-vineyards')/f'{region}.geojson';p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps({'type':'FeatureCollection','features':features,'source':'OpenStreetMap','source_url':'https://www.openstreetmap.org/copyright','license':'ODbL-1.0','attribution':'© OpenStreetMap contributors','modifications':'Retained source geometry; deduplicated overlapping query results; added interior label anchors and navigation metadata.','scope':report['meaning']},ensure_ascii=False,separators=(',',':'))+'\n')
Path('docs/italy-vineyards-import-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False,indent=2))

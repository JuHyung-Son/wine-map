"""Build only SIGPAC VI (vineyard) enclosures intersecting the reference DO.
uv run --with 'pyshp<3' --with shapely --with pyproj python scripts/build_ribera_sigpac.py
Original enclosure geometry is retained; DO certification and ownership are not inferred.
"""
import json,zipfile,io
from pathlib import Path
import shapefile
from shapely.geometry import shape,mapping
from shapely.ops import transform
from pyproj import CRS,Transformer

if __name__=='__main__':
 manifest=json.loads(Path('docs/ribera-sigpac-collection.json').read_text())
 assert len(manifest)==82 and all(x['status']=='downloaded' for x in manifest)
 boundary=shape(json.loads(Path('.data/raw/ribera/ribera-boundary-2020.geojson').read_text())['features'][0]['geometry'])
 features=[];invalid=[];outside=0
 for item in manifest:
  with zipfile.ZipFile(item['file']) as z:
   stem=next(n[:-4] for n in z.namelist() if n.endswith('_RECFE.shp'))
   crs=CRS.from_wkt(z.read(stem+'.prj').decode());convert=Transformer.from_crs(crs,4326,always_xy=True).transform
   r=shapefile.Reader(shp=io.BytesIO(z.read(stem+'.shp')),shx=io.BytesIO(z.read(stem+'.shx')),dbf=io.BytesIO(z.read(stem+'.dbf')),encoding='utf-8')
   for i,row in enumerate(r.iterRecords()):
    v=row.as_dict()
    if v['USO_SIGPAC']!='VI':continue
    id='ribera-sigpac-'+str(v['C_REFREC']).strip()
    g=transform(convert,shape(r.shape(i).__geo_interface__))
    if not g.is_valid or g.is_empty:invalid.append(id);continue
    if not g.intersects(boundary):outside+=1;continue
    props={'id':id,'name':'','region':'ribera','source':'sigpac','source_url':item['source'],'accessed':'2026-10-21','year':2025,'usage_code':'VI','area':item['name'],'bbox':list(g.bounds),'min_display_zoom':13,'note':'2025 SIGPAC의 포도 재배 구획입니다. DO 인증·밭 고유명·생산자 소유 경계가 아닙니다.'}
    features.append({'type':'Feature','properties':props,'geometry':mapping(g)})
 assert features and len({f['properties']['id'] for f in features})==len(features)
 out=Path('.data/build/us-vineyards/ribera.geojson');out.parent.mkdir(parents=True,exist_ok=True)
 out.write_text(json.dumps({'type':'FeatureCollection','source':'ITACyL SIGPAC 2025','features':features},ensure_ascii=False,separators=(',',':')))
 Path('docs/ribera-sigpac-build.json').write_text(json.dumps({'municipal_packages':82,'vineyard_enclosures':len(features),'invalid_skipped':invalid,'outside_reference_boundary_skipped':outside,'usage':'VI','year':2025,'geometry':'original enclosure, not clipped; selected by intersection with 2020 DO boundary','source_kind':'agricultural land use, not DO registration or ownership'},ensure_ascii=False,indent=2)+'\n')
 print('vineyard enclosures',len(features),'invalid skipped',len(invalid),'outside',outside)

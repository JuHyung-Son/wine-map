"""Publish administrative reference boundaries, not the 118 DO population units."""
import json
from pathlib import Path
from shapely.geometry import shape,mapping
src='https://servicios.itacyl.es/arcgis/rest/services/MCSNCyL/MapServer/1'
fc=json.loads(Path('.data/raw/ribera/municipalities-matched.geojson').read_text())
assert len(fc['features'])==82
out=[]
for f in fc['features']:
 g=shape(f['geometry'])
 assert g.is_valid and not g.is_empty
 props={'name':f['properties']['D_NOMBRE'],'source_url':src,'kind':'municipality','note':'Administrative reference, not DO subdivision or vineyard ownership'}
 out.append({'type':'Feature','properties':props,'geometry':mapping(g)})
 out.append({'type':'Feature','properties':props,'geometry':mapping(g.representative_point())})
Path('web/public/data/ribera-municipalities.geojson').write_text(json.dumps({'type':'FeatureCollection','features':out},ensure_ascii=False,separators=(',',':')))
print('82 original municipality boundaries and label points')

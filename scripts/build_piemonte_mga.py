# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""Import consortium public GIS reference MGA geometries; no cadastral/ownership inference.

Run after import_italy_followup.py. Public viewing is not an open redistribution
license: keep the unresolved terms explicit, never relabel as CC BY.
"""
import hashlib,json,unicodedata,xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from pyproj import CRS,Transformer
from shapely import wkt
from shapely.geometry import mapping,shape
from shapely.ops import transform,unary_union
RAW=Path('.data/raw/italy/collection/piemonte/followup/raw')
OUT='/data/piemonte-mga.geojson'
COLOR='#60a6b4'
SOURCE='https://gis.oikosweb.com/consorziotutela/'
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',s).lower() if c.isalnum())
def write(path,value):Path(path).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
def build():
 catalog=json.loads(Path('content/origins.json').read_text());features=[];reports=[]
 for region in ['barolo','barbaresco']:
  mapfile=RAW/(region+'-mapdefinition.xml');crs=CRS.from_wkt(ET.parse(mapfile).findtext('.//CoordinateSystem'))
  params={p.code:p.value for p in crs.coordinate_operation.params}
  assert params=={'8801':0.0,'8802':9.0,'8805':0.9996,'8806':500000.0,'8807':0.0}
  assert abs(crs.ellipsoid.semi_major_metre-6378137)<1e-6
  project=Transformer.from_crs(crs,4326,always_xy=True).transform
  filename=next(RAW.glob(region+'-Docg*Menzioni-features.xml'))
  groups=defaultdict(list);raw_props=defaultdict(list)
  for f in ET.parse(filename).findall('.//Feature'):
   p={v.findtext('Name'):v.findtext('Value') for v in f.findall('Property')};g=wkt.loads(p.pop('geometrie'));assert g.is_valid and not g.is_empty
   key=norm(p['Menzione']);groups[key].append(g);raw_props[key].append(p)
  units={norm(u['name']):u for u in catalog['units'] if u['origin_id']==region}
  # Same first two legal alternatives; preserve the divergent third GIS alias in provenance.
  alias={'mariondinoomonriondinoorocchemoriondino':'mariondinoomonriondinoobriccomoriondino'} if region=='barolo' else {}
  used=set()
  source={'name':'Consorzio · OIKOS public GIS · '+region,'url':'https://map.portalecomuni.net/mapguide/wgis/ddd.html?Cfg=Consorzio'+region.title()+'Accessolibero','type':'official','accessed':'2026-10-22'}
  for key,parts in sorted(groups.items()):
   unit=units[alias.get(key,key)];assert unit['id'] not in used;used.add(unit['id'])
   merged=unary_union(parts);g=transform(project,merged);assert g.is_valid
   w,s,e,n=g.bounds;assert 7.8<w<e<8.3 and 44.4<s<n<44.9
   unit['boundary']={'url':OUT,'meaning':'geographical_unit','source':source,'license':'not-specified','approx':True,'bbox':list(g.bounds)}
   props={'id':unit['id'],'origin_id':region,'name':unit['name'],'kind':'MGA','color':COLOR,'source_url':source['url'],'source_type':'official','license':'not-specified','approx':True,'meaning':'consortium_reference_geographical_unit','min_display_zoom':11,'label_min_zoom':12,'source_names':sorted({p['Menzione'] for p in raw_props[key]}),'source_feature_ids':[p['gid'] for p in raw_props[key]]}
   features.append({'type':'Feature','properties':props,'geometry':mapping(g)})
   point=g.representative_point();features.append({'type':'Feature','properties':props.copy(),'geometry':mapping(point)})
  unmatched=[u for u in units.values() if u['id'] not in used];assert all(norm(u['name']).startswith('delcomunedi') for u in unmatched)
  official=transform(Transformer.from_crs(4326,32632,always_xy=True).transform,shape(json.loads(Path(f'web/public/data/{region}-boundary.geojson').read_text())['features'][0]['geometry']))
  all_geometry=unary_union([g for parts in groups.values() for g in parts]);outside=all_geometry.difference(official).area/all_geometry.area
  assert outside<.005 # Independent production-zone comparison, not a clip or a legal equivalence claim.
  reports.append({'region':region,'raw_features':sum(map(len,groups.values())),'mapped_units':len(used),'unmapped_units':[u['id'] for u in unmatched],'outside_production_zone_fraction':outside,'source_url':source['url'],'raw_sha256':hashlib.sha256(filename.read_bytes()).hexdigest(),'mapdefinition_sha256':hashlib.sha256(mapfile.read_bytes()).hexdigest(),'source_properties':dict(raw_props)})
 assert len(features)==472
 provenance={'source_url':SOURCE,'license':'not-specified','accessed':'2026-10-22','crs_basis':'Public MapDefinition UTM32N/WGS84 ellipsoid parameters equivalent to EPSG:32632; raw FeatureSource CRS unspecified; viewer override EPSG:25832. Reference geometry only.','use_scope':'User requested local inclusion despite unresolved reuse conditions on 2026-10-22. No open license or production publication permission inferred.','limits':['MGA is a geographic name, not a vineyard quality grade or ownership boundary.','11 municipal MGA names lack an explicit MGA vector; administrative boundaries are not substituted.','Minor mismatch with the independently sourced DOCG production zone is retained, not silently clipped.']}
 write('web/public'+OUT,{'type':'FeatureCollection','provenance':provenance,'features':features})
 write('content/origins.json',catalog)
 write('docs/piemonte-mga-import-report.json',{'provenance':provenance,'regions':reports})
 print(json.dumps({r['region']:r['mapped_units'] for r in reports}))
if __name__=='__main__':build()

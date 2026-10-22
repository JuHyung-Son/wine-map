# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""Intersect official production/admin maps as context, never certified municipal MGA.
Run after build_piemonte_mga.py. Original MGA boundary fields remain untouched.
"""
import hashlib,json,unicodedata,xml.etree.ElementTree as ET
from pathlib import Path
from shapely.geometry import Polygon,MultiPolygon,shape,mapping
from shapely.ops import transform,unary_union
from pyproj import Transformer
RAW=Path('.data/raw/italy/piemonte-municipal/communes.gml')
META='https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:7560d0b2-7ae9-421d-94f7-5fac2791f5b9'
NOTE='공식 코뮌 경계와 DOCG 생산구역을 겹쳐 만든 참고 구역입니다. 해당 코뮌 안의 생산구역을 보여 주며, 별도로 확인된 MGA 법정 경계·재배 적격 필지·소유권을 뜻하지 않습니다.'
URL='/data/piemonte-mga.geojson'
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',s).lower() if c.isalnum())
def write(p,v):Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def build():
 ns={'g':'http://www.opengis.net/gml','m':'http://mapserver.gis.umn.edu/mapserver'}
 root=ET.parse(RAW).getroot();assert root.find('g:boundedBy/g:Box',ns).get('srsName')=='EPSG:32632'
 to_geo=Transformer.from_crs(32632,4326,always_xy=True).transform
 to_utm=Transformer.from_crs(4326,32632,always_xy=True).transform
 catalog=json.loads(Path('content/origins.json').read_text());units={norm(u['name'].removeprefix('del comune di ')):u for u in catalog['units'] if u['origin_id']=='barolo' and u['name'].startswith('del comune di ')};assert len(units)==11
 docgfile=Path('web/public/data/barolo-boundary.geojson');docg=transform(to_utm,shape(json.loads(docgfile.read_text())['features'][0]['geometry']))
 fc=json.loads(Path('web/public'+URL).read_text());fc['features']=[f for f in fc['features'] if f['properties'].get('meaning')!='municipal_production_context'];assert len(fc['features'])==472
 source={'name':'Regione Piemonte · BDTRE × DOCG production area (derived context)','url':META,'type':'official','accessed':'2026-10-22'}
 report=[];used=set();geoms=[]
 for m in root.findall('g:featureMember',ns):
  c=list(m)[0];name=c.findtext('m:comune_nom',namespaces=ns);unit=units[norm(name)];assert unit['id'] not in used;used.add(unit['id'])
  parts=[]
  for p in c.findall('.//g:Polygon',ns):
   rings=[[tuple(map(float,v.split(','))) for v in r.text.split()] for r in p.findall('.//g:LinearRing/g:coordinates',ns)]
   parts.append(Polygon(rings[0],rings[1:]))
  admin=MultiPolygon(parts);assert admin.is_valid
  clipped=admin.intersection(docg);assert clipped.is_valid and not clipped.is_empty and clipped.geom_type in ('Polygon','MultiPolygon')
  assert clipped.difference(docg).area<.01 and clipped.difference(admin).area<.01
  g=transform(to_geo,clipped);repair_delta=0
  if not g.is_valid:
   fixed=g.buffer(0);assert fixed.is_valid and abs(fixed.area-g.area)<1e-12
   repair_delta=fixed.area-g.area;g=fixed
  geoms.append(clipped)
  # Legal boundary remains null: the displayable context is a different field.
  assert unit['boundary'] is None
  unit['context_boundary']={'url':URL,'meaning':'municipal_production_context','source':source,'license':'CC-BY-4.0','approx':True,'bbox':list(g.bounds),'note':NOTE}
  for s in [source,next(o for o in catalog['origins'] if o['id']=='barolo')['boundary']['source']]:
   if s['url'] not in [x['url'] for x in unit['sources']]:unit['sources'].append(s)
  props={'id':unit['id'],'origin_id':'barolo','name':unit['name'],'kind':'Comune · DOCG','color':'#60a6b4','approx':True,'source_url':META,'source_type':'official','license':'CC-BY-4.0','meaning':'municipal_production_context','min_display_zoom':9,'label_min_zoom':10,'max_display_zoom':12,'municipality':name}
  fc['features'] += [{'type':'Feature','properties':props,'geometry':mapping(g)},{'type':'Feature','properties':props.copy(),'geometry':mapping(g.representative_point())}]
  report.append({'id':unit['id'],'municipality':name,'administrative_area_ha':admin.area/1e4,'production_context_ha':clipped.area/1e4,'outside_docg_removed_ha':admin.difference(docg).area/1e4,'bbox':list(g.bounds),'projection_roundoff_repair_deg2':repair_delta})
 assert len(used)==11
 union=unary_union(geoms);missing=docg.difference(union);gap=missing.area/docg.area
 # Do not fill discrepancies or attribute them to a neighbouring municipality.
 unassigned=[{'area_ha':p.area/1e4,'centroid':list(transform(to_geo,p.centroid).coords)[0]} for p in sorted(missing.geoms,key=lambda g:g.area,reverse=True) if p.area>1]
 alba_root=ET.parse(RAW.with_name('alba.gml')).getroot();members=alba_root.findall('g:featureMember',ns);assert len(members)==1
 alba_record=list(members[0])[0];assert alba_record.findtext('m:comune_nom',namespaces=ns)=='Alba'
 alba_parts=[]
 for p in alba_record.findall('.//g:Polygon',ns):
  rings=[[tuple(map(float,v.split(','))) for v in r.text.split()] for r in p.findall('.//g:LinearRing/g:coordinates',ns)];alba_parts.append(Polygon(rings[0],rings[1:]))
 alba=MultiPolygon(alba_parts);assert alba.is_valid
 conflict_ha=missing.intersection(alba).area/1e4;assert 89<conflict_ha<91
 provenance={'admin_url':META,'admin_request':json.loads(RAW.with_name('request.json').read_text()),'admin_sha256':hashlib.sha256(RAW.read_bytes()).hexdigest(),'production_sha256':hashlib.sha256(docgfile.read_bytes()).hexdigest(),'source_crs':'EPSG:32632','output_crs':'EPSG:4326','license':'CC-BY-4.0','method':'intersection of official DOCG production area and official administrative polygons','meaning':'municipal_production_context','uncovered_docg_fraction':gap,'unassigned_fragments':unassigned,'alba_conflict_ha':conflict_ha,'alba_sha256':hashlib.sha256(RAW.with_name('alba.gml').read_bytes()).hexdigest(),'legal_source':'https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/24322','legal_basis':'Article 3 production area municipalities and Article 8 municipal names. No claim of independently verified municipal MGA geometry.','limits':[NOTE,'The official DOCG and eleven municipal datasets leave 1.30% unassigned. The largest ~89.89 ha fragment is within current BDTRE Alba and outside OIKOS DOCG/MGA; this is a source conflict, not rounding. No gap is filled by proximity.']}
 fc['provenance']['municipal_context']=provenance
 next(o for o in catalog['origins'] if o['id']=='barolo')['boundary']['note']='공식 DOCG 지도와 최신 코뮌 지도 사이에 불일치가 있습니다. 약 90ha는 최신 행정 지도상 Alba에 속하며 협회 GIS의 생산구역에도 포함되지 않습니다. 원본을 임의로 수정하지 않았으며 법정 경계 판정에 사용할 수 없습니다.'
 write('web/public'+URL,fc);write('content/origins.json',catalog);write('docs/piemonte-municipal-context-report.json',{'provenance':provenance,'features':report})
 print(json.dumps({'context_units':len(report),'uncovered_docg_fraction':gap}))
if __name__=='__main__':build()

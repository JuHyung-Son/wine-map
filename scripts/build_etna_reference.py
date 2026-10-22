# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Preserve all 133 legal descriptions; include only non-partial reconstructed references.

Third-party source reports processing coverage, not authoritative legal accuracy.
The approximate DOC envelope and incomplete Contrada reconstructions are excluded.
"""
import hashlib,json,unicodedata
from pathlib import Path
from shapely.geometry import shape,mapping
RAW=Path('.data/raw/italy/etna-reference/etna-doc-crus.json')
URL='https://oraziocampoli.com/wp-content/uploads/oc-maps/sicily-sicilia/etna-doc-crus.json'
NOTE='제3자가 규정·지적도·도로·수계를 조합해 재구성한 참고 경계입니다. 공식 확정 경계가 아니며 법정 구역·밭의 적격성·소유권 판정에 사용할 수 없습니다.'
def norm(s):return ''.join(c for c in unicodedata.normalize('NFKD',s).lower() if c.isalnum())
def write(p,v):Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def build():
 catalog=json.loads(Path('content/origins.json').read_text());units={u['id']:u for u in catalog['units'] if u['origin_id']=='etna'}
 legal=json.loads(Path('.data/raw/italy/collection/etna/followup/legal-contrada-boundary-text.json').read_text());assert len(legal)==133
 by_identity={(u['municipality'],u['name']):u for u in units.values()};assert len(by_identity)==133
 for row in legal:
  unit=by_identity[(row['municipality'],row['name'])];assert unit['name']==row['name'] and unit['municipality']==row['municipality']
  unit['legal_definition']={'text':' '.join(row['source_excerpt'].split()),'source':{'name':'DOC Etna · Disciplinare 28/02/2023 · Allegato','url':row['source_url'],'type':'official','accessed':'2026-10-22'}}
 by_name={norm(u['name']):u for u in units.values() if u['municipality']=='CASTIGLIONE DI SICILIA'}
 raw=json.loads(RAW.read_text());features=[];excluded=[];included=[];repairs=[]
 source={'name':'Orazio Campoli · Italian Wine Map · reconstructed Contrada','url':URL,'type':'secondary','accessed':'2026-10-22'}
 for f in raw['features']:
  p=f['properties']
  if p['kind']!='cru':continue # Sheet/context polygons are not Contrada.
  unit=by_name[norm(p['name'])]
  if p.get('partial') or p['bounds_used']!=p['bounds_total']:
   excluded.append({'id':unit['id'],'source_properties':p,'reason':'Incomplete source reconstruction; no boundary substitution'});continue
  g=shape(f['geometry']);assert not g.is_empty
  if not g.is_valid:
   fixed=g.buffer(0);assert fixed.is_valid and abs(fixed.area-g.area)<1e-12
   repairs.append({'name':p['name'],'roundoff_area_change_deg2':fixed.area-g.area});g=fixed
  w,s,e,n=g.bounds;assert 14.8<w<e<15.3 and 37.5<s<n<38.0
  unit['boundary']={'url':'/data/etna-contrada-reference.geojson','meaning':'geographical_unit','source':source,'license':'not-specified','approx':True,'bbox':list(g.bounds),'note':NOTE}
  props={'id':unit['id'],'name':unit['name'],'origin_id':'etna','kind':'Contrada','color':'#c68b61','approx':True,'source_type':'secondary','source_url':URL,'meaning':'third_party_reference_geographical_unit','license':'not-specified','min_display_zoom':11,'label_min_zoom':12,'source_properties':p}
  features.append({'type':'Feature','properties':props,'geometry':mapping(g)});features.append({'type':'Feature','properties':props.copy(),'geometry':mapping(g.representative_point())});included.append(unit['id'])
 assert len(included)==7 and len(excluded)==26
 report={'source_url':URL,'source_type':'secondary','license':'not-specified','sha256':hashlib.sha256(RAW.read_bytes()).hexdigest(),'accessed':'2026-10-22','included':included,'excluded':excluded,'zero_area_geometry_repairs':repairs,'source_provenance':raw['properties'],'legal_text_entries':len(legal),'legal_boundary_description_entries':sum(r['boundary_description_available'] for r in legal),'limits':['Source coverage counters do not establish legal correctness.','Seven approximate references, not all 133 Contrada.','The source approximate Etna DOC envelope was rejected: it omits road, valley and lava-flow boundary conditions.','Source compilation terms unresolved; upstream OSM is ODbL, cadastral sources have their own terms.']}
 write('web/public/data/etna-contrada-reference.geojson',{'type':'FeatureCollection','provenance':report,'features':features});write('content/origins.json',catalog);write('docs/etna-reference-import-report.json',report)
 print('7 secondary reference areas; 133 official regulatory descriptions; 26 incomplete source shapes excluded')
if __name__=='__main__':build()

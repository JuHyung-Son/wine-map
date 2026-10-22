# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Apply reviewed round-five evidence without replacing unknown shapes."""
import copy,hashlib,json
from pathlib import Path
from shapely.geometry import shape,Polygon,mapping
ROOT=Path('.data/raw/italy/collection/round5')
REPORT=Path('docs/italy-round5-import-report.json')
def read(p):return json.loads(Path(p).read_text())
def write(p,v):Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def digest(v):return hashlib.sha256(json.dumps(v,ensure_ascii=False,sort_keys=True).encode()).hexdigest()
def build():
 paths=['content/producers.json','content/origins.json','content/us-vineyards.json','content/us-vineyard-geography.geojson']
 before={p:read(p) for p in paths}
 report=read(REPORT) if REPORT.exists() else {'checked_at':'2026-10-23','before_file_sha256':{p:hashlib.sha256(Path(p).read_bytes()).hexdigest() for p in paths},'before_records':{'producers':{},'vineyards':{},'origins':{}},'added_geography_ids':[]}
 producers=copy.deepcopy(before[paths[0]])
 rows=read(ROOT/'producers/candidates.json');reviewed=[r for r in rows if r['status']=='verified'];assert len(reviewed)==1
 for r in reviewed:
  p=next(p for p in producers if p['id']==r['id']);assert p['region']=='chianti-classico' and (p.get('lonlat') is None or p['lonlat']==r['lonlat'])
  report['before_records']['producers'].setdefault(p['id'],copy.deepcopy(p))
  p.update(lonlat=r['lonlat'],coord_src=r['coord_src'],coord_evidence=r['coord_evidence'])
  # Address point, not a surveyed winery building or vineyard.
  p['coordinate_kind']=r['coordinate_kind'];p['coordinate_checked_at']=r['accessed']
  if r['source_url'] not in p['sources']:p['sources'].append(r['source_url'])
 write(paths[0],producers)
 fc=read(ROOT/'etna/doc-reference-candidate.geojson');assert len(fc['features'])==1
 f=fc['features'][0];g=shape(f['geometry']);assert g.is_valid and g.geom_type=='Polygon'
 # Sub-pixel union slivers are not statutory enclaves. Keep the source untouched.
 g=Polygon(g.exterior);f['geometry']=mapping(g)
 f['properties'].update(D_DO='≈ Etna DOC',meaning='georeferenced_appellation_overview',min_display_zoom=7,max_display_zoom=11)
 registration=read(ROOT/'etna/registration.json');assert 3==len([a for a in registration['anchors'] if a['role']=='holdout'])
 fc['provenance']={'source_url':f['properties']['source_url'],'registration':registration,'use':'Low-zoom approximate overview, not a legal boundary','removed_union_sliver_holes':277,'source_candidate_sha256':hashlib.sha256((ROOT/'etna/doc-reference-candidate.geojson').read_bytes()).hexdigest()}
 write('web/public/data/etna-doc-reference.geojson',fc)
 catalog=copy.deepcopy(before[paths[1]]);origin=next(o for o in catalog['origins'] if o['id']=='etna')
 report['before_records']['origins'].setdefault('etna',copy.deepcopy(origin))
 note='협회 개요 지도를 지리보정한 근사 산지 범위입니다. 독립 대조점에서 약 289~621m 차이가 확인됐으며 이 값이 전체 오차 상한은 아닙니다. 법정 경계·밭의 인증·소유 경계가 아닙니다.'
 origin['boundary']={'url':'/data/etna-doc-reference.geojson','meaning':'appellation','source':{'name':'Consorzio Etna DOC · overview map · georeferenced reference','url':f['properties']['source_url'],'type':'official','accessed':'2026-10-23'},'license':'not-specified','approx':True,'bbox':list(g.bounds),'note':note}
 write(paths[1],catalog)
 vineyards=copy.deepcopy(before[paths[2]]);geography=copy.deepcopy(before[paths[3]])
 candidates=read(ROOT/'vineyards/pagliarese-candidates.geojson')['features'];validation=read(ROOT/'vineyards/pagliarese-validation.json')
 assert {f['properties']['id'] for f in candidates}=={'named-it-vineyard-felsina-quercione','named-it-vineyard-felsina-quadri'}
 report['vineyard_candidates']=[]
 for candidate in candidates:
  props=candidate['properties'];vid=props['id'];v=next(v for v in vineyards if v['id']==vid)
  report['before_records']['vineyards'].setdefault(vid,copy.deepcopy(v));g=shape(candidate['geometry']);assert g.is_valid and g.geom_type=='Polygon'
  gid='registered-'+vid.removeprefix('named-');assert not v['geometry_ids'] or v['geometry_ids']==[gid]
  f={'type':'Feature','geometry':mapping(g),'properties':{'id':gid,'canonical_id':vid,'name':v['name'],'region':v['region'],'source':'official','source_url':props['source_url'],'accessed':'2026-10-23','source_snapshot':'2026 producer schematic; independently checked against 2023 orthophoto','approx':True,'meaning':'georeferenced_vineyard_reference','location_method':'map-registration','uncertainty_m':100,'reference_sources':[validation['reference']['url'],validation['cross_identification_map']],'not_ownership':True,'min_display_zoom':13,'license':props['license'],'error_note':props['counterevidence']}}
  existing=next((x for x in geography['features'] if x['properties']['id']==gid),None)
  if existing:assert existing==f
  else:geography['features'].append(f)
  if gid not in report['added_geography_ids']:report['added_geography_ids'].append(gid)
  v['geometry_ids']=[gid]
  v['note']='생산자의 도식 지도를 옮긴 근사 참고면입니다. 실제 재배 구획 전체와 일치하지 않으며 소유 경계가 아닙니다. 지리보정 대조점 오차는 약 34m RMS이며 전체 오차 상한은 아닙니다.'
  v['note']+= ' 남쪽 식재 연장 부분이 빠져 있습니다.' if props['name']=='Quercione' else ' 서쪽 숲·농로 가장자리가 포함되는 등 원본 도식의 왜곡이 있습니다.'
  v['additional_sources']=list(dict.fromkeys(v.get('additional_sources',[])+[props['source_url'],validation['cross_identification_map'],validation['reference']['url']]))
  report['vineyard_candidates'].append(props)
 write(paths[2],vineyards)
 Path(paths[3]).write_text(json.dumps(geography,ensure_ascii=False,separators=(',',':'))+'\n')
 report['producer_candidates']=rows
 report['etna_doc']={'registration':registration,'note':note,'valid_source_fills':23,'degenerate_source_fills_excluded':1,'reference_only':True,'maxzoom':11}
 report['after_file_sha256']={p:hashlib.sha256(Path(p).read_bytes()).hexdigest() for p in paths}
 write(REPORT,report)
 print('1 producer address point; 2 vineyard reference footprints; 1 approximate DOC overview, no new Contrada')
if __name__=='__main__':build()

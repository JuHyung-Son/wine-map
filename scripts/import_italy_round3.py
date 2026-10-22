# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Apply reviewed third-round evidence, preserving current vs historical distinctions.
Run after the base/follow-up and PDF builders. Local, no network writes.
"""
import hashlib,json,unicodedata
from pathlib import Path
from shapely.geometry import shape,mapping,Point
ROOT=Path('.data/raw/italy/collection')
inputs={}
def read(p):
 p=Path(p);data=p.read_bytes();inputs[str(p)]=hashlib.sha256(data).hexdigest();return json.loads(data)
def write(p,x,compact=False):Path(p).write_text(json.dumps(x,ensure_ascii=False,indent=None if compact else 2,separators=(',',':') if compact else None)+'\n')
def norm(x):return ''.join(c for c in unicodedata.normalize('NFKD',x).lower() if c.isalnum())
def build():
 producers=read('content/producers.json');ps={p['id']:p for p in producers}
 catalog=read('content/origins.json');origins={'origin:'+o['id'] for o in catalog['origins']}
 report={'accessed':'2026-10-22','coordinates':[],'wines':[],'held_coordinates':[]}
 for region,file in [('chianti','chianti/round3/producer-coordinate-candidates.json'),('etna','etna/round3-producers/coordinates-confirmed.json')]:
  for r in read(ROOT/file):
   pid=r.get('producer_id',r.get('id'));p=ps[pid]
   if region=='chianti' and not r['status'].startswith('verified_'):
    report['held_coordinates'].append(r);continue
   coords=r['lonlat'];assert 10<coords[0]<16 and 36<coords[1]<45
   assert p.get('lonlat') is None or p['lonlat']==coords,(pid,'would replace previous location')
   evidence=r['coord_evidence'];google=region=='etna' or 'Google' in str(evidence) or 'google' in r.get('resolved_url','')
   link=r.get('resolved_url') or r.get('place_url') or r['source_url']
   p.update(lonlat=coords,coord_src='google-maps' if google else 'official-directory' if pid=='it-chianti-villa-cerna' else 'official',coord_evidence=link)
   report['coordinates'].append(r)
 for file in ['chianti/round3/wine-candidates.json','etna/round3-producers/wines-confirmed.json']:
  for r in read(ROOT/file):
   p=ps[r['producer_id']];assert r['appellation'] in origins
   old=next((w for w in p['wines'] if w['id']==r['id']),None)
   if old:assert old['source_url']==r['source_url'];report['wines'].append(r);continue
   assert not any(norm(w['name'])==norm(r['name']) for w in p['wines']),(p['id'],r['name'],'duplicate name')
   w={k:r[k] for k in ['id','name','colour','appellation','source_url']};w['source_type']='official'
   w['note']='공식 상품 자료에서 확인한 뀌베입니다. 원산지 표기는 해당 자료에 한정되며 모든 빈티지의 인증을 뜻하지 않습니다.'
   if r.get('vintage'):w['note']+=f" {r['vintage']} 빈티지의 근거입니다."
   terms=r.get('wine_terms',[])
   if r['appellation']=='origin:etna':
    if 'Bianco Superiore' in r['name']:terms=['Bianco Superiore']
    elif 'Rosso Riserva' in r['name']:terms=['Rosso Riserva']
   if terms:w['wine_terms']=terms
   p['wines'].append(w);report['wines'].append(r)
 write('content/producers.json',producers)
 entries=read('content/us-vineyards.json');ns={v['id']:v for v in entries}
 maps=[]
 for row in read(ROOT/'chianti/round3/vineyard-map-candidates.json'):
  if not row.get('asset_url'):continue
  entry=ns[row['id']]
  for url in [row['source_url'],row['asset_url']]:
   if url!=entry['source_url'] and url not in entry.setdefault('additional_sources',[]):entry['additional_sources'].append(url)
  maps.append(row)
 report['vineyard_source_maps']=maps
 write('content/us-vineyards.json',entries)
 # Two complete source paths, independently located by full official toponym groups.
 # Sheet mismatches remain explicit; these do not pass the legal-boundary screen.
 path=Path('web/public/data/etna-contrada-reference.geojson');geo=read(path);units={u['id']:u for u in catalog['units']}
 candidates=read(ROOT/'etna/round3-boundaries/two-reviewable-reference-candidates.geojson')['features'];ids={f['properties']['id'] for f in candidates};geo['features']=[f for f in geo['features'] if f['properties']['id'] not in ids]
 for f in candidates:
  p=f['properties'];g=shape(f['geometry']);u=units[p['id']]
  assert g.is_valid and len(p['official_name_parts'])>=3 and all(g.covers(Point(a['coordinates'])) for a in p['official_name_parts'])
  note='생산자 홍보 지도를 지리보정한 참고면입니다. 공식 지도 지명 위치는 대조했으나 법정 도엽 비교 기준을 일부 충족하지 못했습니다. 도로·하천 조건은 미검증이며 법정 경계·현재 밭 인증·소유 경계가 아닙니다.'
  u['boundary']={'url':'/data/etna-contrada-reference.geojson','meaning':'geographical_unit','source':{'url':p['source_url'],'name':'Cottanera · georeferenced promotional reference','type':'secondary','accessed':'2026-10-22'},'license':'not-specified','approx':True,'bbox':list(g.bounds),'note':note}
  props={'id':u['id'],'name':u['name'],'origin_id':'etna','kind':'Contrada','color':'#c68b61','approx':True,'source_type':'secondary','source_url':p['source_url'],'meaning':'georeferenced_promotional_reference','license':'not-specified','min_display_zoom':11,'label_min_zoom':12,'source_page':2,'source_number':p['number']}
  geo['features'] += [{'type':'Feature','properties':props,'geometry':mapping(g)},{'type':'Feature','properties':props.copy(),'geometry':mapping(g.representative_point())}]
 report['etna_reference_candidates']=[f['properties'] for f in candidates]
 write(path,geo,True);write('content/origins.json',catalog)
 report['input_sha256']=inputs.copy();report['counts']={'coordinates':len(report['coordinates']),'wines':len(report['wines']),'historical_references':0,'additional_etna_reference_areas':len(candidates)}
 write('docs/italy-round3-import-report.json',report);print(json.dumps(report['counts']))
if __name__=='__main__':build()

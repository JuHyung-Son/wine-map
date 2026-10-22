# /// script
# requires-python = ">=3.12"
# dependencies = ["pdfplumber==0.11.9", "shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""Georeference nine independently located PDF reference areas, not legal boundaries.
Run after build_etna_reference.py. Never replace existing reference areas or sheet polygons.
"""
import hashlib,json
from pathlib import Path
import pdfplumber
from shapely import make_valid
from shapely.geometry import Polygon,Point,shape,mapping
from shapely.affinity import affine_transform
from shapely.ops import transform,unary_union
from pyproj import Transformer
RAW=Path('.data/raw/italy/etna-reference/cottanera-map.pdf')
SHA='22b9888264c540d11805efa392ed9526279dc7d724d6c034c7121ca51c6f6e52'
SOURCE='https://indigenousselections.com/wp-content/uploads/2024/08/Cottanera-Contrade-Map-2-page.pdf'
AFFINE=[.00022522056091892558,-.000003023343454404389,-.00000003555582591426631,-.0001746319771499515,14.817247041168687,37.93961506682314]
# Page two, outline-number centre, path index, canonical name, legally referenced sheets.
CANDIDATES=[(8,1803,'Acquafredda',[1],(924.637,255.5549)),(13,1815,'Mille Cocchita',[3,5],(1074.24315,285.61445)),(16,1818,'Arcuria',[21],(1035.36735,342.52075)),(20,1830,'Santo Spirito',[36,37,61],(936.6692,417.5107)),(25,1860,'Guardiola',[61],(952.5882,480.24215))]
TOPONYMS={3:(184676,'ALLEGRACORI'),4:(184623,'CIARAMBELLA'),6:(198066,'FEUDO'),7:(198068,'IMBISCHI')}
CANDIDATES += [(3,1788,'Allegracore',[],None),(4,1791,'Ciarambella',[],None),(6,1800,'Feudo',[],None),(7,1797,'Imbischi',[],None)]
POINT_NOTE='생산자 홍보 지도를 지리보정한 참고면입니다. 공공 지도의 같은 지명 위치가 구역 안에 있음을 확인했지만, 지명점은 경계·도로·하천 조건의 증명이 아닙니다. 수십~수백 미터 차이가 날 수 있으며 법정 경계·밭의 인증·소유권을 뜻하지 않습니다.'
NOTE='생산자 홍보 지도의 도형을 기존 참고 경계에 맞춰 옮겼습니다. 규정이 가리키는 공공 지적 도엽으로 위치를 대조했지만 도로·하천 등 전체 법정 조건은 검증하지 않았습니다. 수십~수백 미터 차이가 날 수 있는 참고면이며 법정 경계·밭의 인증·소유권을 뜻하지 않습니다.'
EXCLUDED={1:'circular inset clipping',2:'circular inset clipping',3:'western extrapolation; no independent position validation',4:'western extrapolation; no independent position validation',5:'western extrapolation; no independent position validation',6:'western extrapolation; no independent position validation',7:'western extrapolation; no independent position validation',9:'sheet inclusion about 60%; substantial mismatch',10:'sheet inclusion about 82%; mismatch',11:'circular inset clipping',12:'circular inset clipping',14:'circular inset clipping',15:'maximum sheet departure about 173 m exceeds 150 m screening limit',17:'existing reference retained',18:'circular inset clipping; existing reference retained',19:'Calderara identity ambiguous and independent location not verified',21:'sheet inclusion about 77%; substantial mismatch',22:'existing reference retained',23:'circular inset clipping',24:'independent sheet comparison not performed',26:'existing reference retained',27:'sheet inclusion about 86%; mismatch',28:'independent sheet comparison not performed',29:'circular inset clipping',30:'sheet inclusion about 79%; mismatch',31:'sheet inclusion about 55%; substantial mismatch'}
for number in TOPONYMS:del EXCLUDED[number]
EXCLUDED[5]='official SAN / TEODORO place points lie outside this shape and inside neighbouring Ciarambella'
def write(p,v):Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def polygon(curve):
 pts=[]
 for command in curve['path']:
  assert command[0] in ('m','l','h')
  if command[0]!='h':pts.append(command[1])
 g=Polygon(pts);repair=None
 if not g.is_valid:
  fixed=make_valid(g);assert fixed.is_valid and fixed.geom_type in ('Polygon','MultiPolygon') and abs(fixed.area-g.area)/g.area<.001
  repair={'method':'make_valid','area_change_page_points_squared':fixed.area-g.area,'reason':'small self-crossing in original filled PDF path'};g=fixed
 assert not g.is_empty
 return g,repair

def build():
 assert hashlib.sha256(RAW.read_bytes()).hexdigest()==SHA
 page=pdfplumber.open(RAW).pages[1];assert len(page.curves)==2126
 circle=Point(911.2231,373.5824).buffer(247.1025,quad_segs=256)
 project=Transformer.from_crs(4326,32633,always_xy=True).transform
 catalog=json.loads(Path('content/origins.json').read_text());units=[u for u in catalog['units'] if u['origin_id']=='etna']
 places_file=RAW.with_name('ctr-place-names.geojson');places={f['properties']['OBJECTID']:f for f in json.loads(places_file.read_text())['features']}
 out=Path('web/public/data/etna-contrada-reference.geojson');fc=json.loads(out.read_text());fc['features']=[f for f in fc['features'] if f['properties'].get('source_url')!=SOURCE];assert len(fc['features'])==14
 manifest=json.loads(RAW.with_name('sheets').joinpath('manifest.json').read_text());sheet_sources={m['sheet']:m for m in manifest};checks=[]
 source={'name':'Cottanera · Contrade promotional map · georeferenced reference','url':SOURCE,'type':'secondary','accessed':'2026-10-22'}
 for number,index,name,sheets,anchor in CANDIDATES:
  p,repair=polygon(page.curves[index]);assert circle.covers(p)
  if anchor:assert p.covers(Point(anchor))
  g=affine_transform(p,AFFINE);assert g.is_valid;metres=transform(project,g);parts=[];evidence=[]
  for sheet in sheets:
   file=RAW.with_name('sheets')/f'{sheet}.geojson';raw=json.loads(file.read_text());assert len(raw['features'])==1
   f=raw['features'][0];props=f['properties'];assert props['COMUNE']=='C297' and props['FOGLIO']==str(sheet) and props['ALLEGATO'].strip()=='' and props['SVILUPPO'].strip()==''
   parts.append(transform(project,shape(f['geometry'])));evidence.append({**sheet_sources[sheet],'sha256':hashlib.sha256(file.read_bytes()).hexdigest()})
  ratio=None;departure=None;place_evidence=None
  if sheets:
   zone=unary_union(parts);ratio=metres.intersection(zone).area/metres.area
   # Dense sampling screens location, not legal road/stream compliance.
   count=int(metres.length)+1;departure=max(metres.boundary.interpolate(i/count,normalized=True).distance(zone) for i in range(count+1))
   assert ratio>=.95 and departure<=150,(name,ratio,departure)
  else:
   objectid,label=TOPONYMS[number];place=places[objectid];assert place['properties']['TESTO']==label and g.covers(shape(place['geometry']))
   place_evidence={**json.loads(RAW.with_name('ctr-request.json').read_text()),'sha256':hashlib.sha256(places_file.read_bytes()).hexdigest(),'objectid':objectid,'source_text':label,'location_inside':True,'limits':'An official toponym point independently supports location, not the surrounding boundary or all legal conditions.'}
  matches=[u for u in units if u['name']==name];assert len(matches)==1;unit=matches[0];assert not unit['boundary'] or unit['boundary']['source']['url']==SOURCE
  unit['boundary']={'url':'/data/etna-contrada-reference.geojson','meaning':'geographical_unit','source':source,'license':'not-specified','approx':True,'bbox':list(g.bounds),'note':NOTE if sheets else POINT_NOTE}
  props={'id':unit['id'],'name':unit['name'],'origin_id':'etna','kind':'Contrada','color':'#c68b61','approx':True,'source_type':'secondary','source_url':SOURCE,'meaning':'georeferenced_promotional_reference','license':'not-specified','min_display_zoom':11,'label_min_zoom':12,'source_page':2,'source_number':number}
  fc['features'] += [{'type':'Feature','properties':props,'geometry':mapping(g)},{'type':'Feature','properties':props.copy(),'geometry':mapping(g.representative_point())}]
  checks.append({'id':unit['id'],'name':name,'pdf_number':number,'curve_index':index,'number_outline_center':anchor,'reference_sheets':sheets,'source_path_repair':repair,'sheet_area_inclusion':ratio,'sampled_max_sheet_departure_m':departure,'sheet_sources':evidence,'validation_kind':'cadastral_sheet' if sheets else 'official_toponym','official_toponym':place_evidence,'legal_text':unit['legal_definition']})
 # Original calibration shapes are retained in the map; PDF uses them only as anchors.
 report={'source_url':SOURCE,'pdf_sha256':SHA,'parser':'pdfplumber 0.11.9','source_type':'secondary','license':'not-specified','affine_lonlat_from_page_xy':AFFINE,'fit_units':['Verzella','Muganazzi','Rampante'],'fit_method':'Same-name bidirectional boundary nearest points; affine least squares, 21 iterations; fixed transform retained for reproducibility','held_out_reference':'Malpasso: mean boundary discrepancy 42.17 m, 95th percentile 126.01 m, max190.31m; clipped source, not independent survey truth','screening':'Five areas: >=95% within legally referenced sheets and sampled departure <=150m. Four Randazzo areas: matching official CTR toponym inside. These are separate location screens, not legal certification.','included':checks,'excluded_pdf_numbers':EXCLUDED,'limits':['All nine areas are approximate promotional-map references, not official Contrada geometry.','Official sheets verify broad location only; road/stream legal conditions and historical cadastral changes have not been validated.','CC BY4.0 cadastral validation data does not grant rights to the source PDF.']}
 fc['provenance']['promotional_map_reference']=report
 write(out,fc);write('content/origins.json',catalog);write('docs/etna-pdf-reference-report.json',report)
 print(json.dumps([(r['name'],r['validation_kind'],round(r['sheet_area_inclusion'],4) if r['sheet_area_inclusion'] is not None else None) for r in checks]))
if __name__=='__main__':build()

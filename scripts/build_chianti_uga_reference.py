# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2", "svgpathtools==1.7.2"]
# ///
"""Georeference six consortium diagram polygons, preserving the five GIS boundaries.

The affine fit is calibrated on those five regions, not an independent survey.
Never call the output an exact legal or cadastral boundary.
"""
import hashlib,json,re,xml.etree.ElementTree as ET
from pathlib import Path
from svgpathtools import parse_path
from shapely.geometry import Polygon,shape,mapping
from shapely.affinity import affine_transform
from shapely.ops import transform
from pyproj import Transformer
RAW=Path('.data/raw/italy/chianti-uga-svg/uga.svg')
SHA='88b0b68b22d96ec74a435fbf778edb09a253a7a0ce51dee0a2ce1b9465583d27'
URL='https://www.chianticlassico.com/territorio/uga/'
AFFINE=[99.9675987251,0.1550357642,-0.0301715557,-100.302855361,653723.791640,4856627.075979]
CLASSES={'st12':'San Casciano','st9':'Montefioralle','st6':'Panzano','st10':'San Donato in Poggio','st14':'Castellina','st13':'Vagliagli','st2':'Castelnuovo Berardenga','st11':'Gaiole','st7':'Radda','st8':'Lamole','st1':'Greve'}
ENDPOINTS={'st1':(344.4,234.4),'st9':(314.9,274.6),'st6':(327.9,318.6),'st8':(374.9,318.6),'st13':(374.9,514.1),'st2':(472,498.3)}
COLORS={name:'#a4779b' for name in ['Greve','Montefioralle','Panzano','Lamole','Vagliagli','Castelnuovo Berardenga']}
NOTE='협회 도식 지도를 기존 GIS 구역에 맞춰 옮긴 추정 경계입니다. 일반화로 실제 경계와 수백 미터 차이가 날 수 있으며 법정 경계·필지 판정에 사용할 수 없습니다.'
def write(p,v):Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def build():
 data=RAW.read_bytes();assert hashlib.sha256(data).hexdigest()==SHA
 root=ET.fromstring(data);polygons={};repairs=[]
 for el in root.iter():
  cl=el.get('class')
  if cl not in CLASSES:continue
  if el.tag.endswith('path'):
   path=parse_path(el.get('d'));pts=[(z.real,z.imag) for seg in path for z in [seg.point(t) for t in (0,1/3,2/3,1)]]
  elif el.tag.endswith('polygon'):
   vals=list(map(float,re.findall(r'-?\d+(?:\.\d+)?',el.get('points'))));pts=list(zip(vals[::2],vals[1::2]))
  else:continue
  original=Polygon(pts);p=original.buffer(0)
  if p.area<=500:continue # SVG pattern definitions, not geographical units.
  assert cl not in polygons and p.is_valid
  if not original.is_valid:repairs.append({'class':cl,'area_change_svg_units':p.area-original.area})
  polygons[cl]=p
 assert set(polygons)==set(CLASSES)
 from shapely.geometry import Point
 for cl,pt in ENDPOINTS.items():
  assert polygons[cl].covers(Point(pt))
  assert sum(p.covers(Point(pt)) for p in polygons.values())==1
  # Ground truth is a leader-line endpoint in the SVG, not an invented anchor.
  assert any(e.get('class')=='st25' and e.tag.endswith('line') and any(abs(float(e.get(x,'-999'))-pt[0])<.01 and abs(float(e.get(y,'-999'))-pt[1])<.01 for x,y in [('x1','y1'),('x2','y2')]) for e in root.iter())
 projected={CLASSES[cl]:affine_transform(g,AFFINE) for cl,g in polygons.items()}
 to_utm=Transformer.from_crs(4326,32632,always_xy=True).transform;to_geo=Transformer.from_crs(32632,4326,always_xy=True).transform
 fc=json.loads(Path('web/public/data/italy-geographical-units.geojson').read_text())
 original=[f for f in fc['features'] if f['geometry']['type']!='Point' and not f['properties'].get('approx')];assert len(original)==5
 validation=[]
 for f in original:
  name=f['properties']['name'];g=transform(to_utm,shape(f['geometry']));ref=projected[name];iou=ref.intersection(g).area/ref.union(g).area;assert iou>.97
  major=max(g.geoms,key=lambda p:p.area) if g.geom_type=='MultiPolygon' else g
  distance=ref.boundary.hausdorff_distance(major.boundary);assert distance<500
  validation.append({'name':name,'fit_area_iou':iou,'fit_boundary_hausdorff_m':distance})
 fc['features']=[f for f in fc['features'] if not f['properties'].get('approx')]
 catalog=json.loads(Path('content/origins.json').read_text());units={u['name']:u for u in catalog['units'] if u['origin_id']=='chianti-classico'}
 source={'name':'Consorzio Chianti Classico · UGA diagram','url':URL,'type':'official','accessed':'2026-10-22'}
 for name,color in COLORS.items():
  unit=units[name];g=transform(to_geo,projected[name])
  if not g.is_valid:
   fixed=g.buffer(0);assert fixed.is_valid and abs(fixed.area-g.area)<1e-12
   repairs.append({'name':name,'projected_roundoff_area_change_deg2':fixed.area-g.area});g=fixed
  props={'id':unit['id'],'name':name,'kind':'UGA','color':color,'origin_id':'chianti-classico','source_url':URL,'source_type':'official','approx':True,'meaning':'georeferenced_reference_map','license':'not-specified'}
  fc['features'].append({'type':'Feature','properties':props,'geometry':mapping(g)})
  fc['features'].append({'type':'Feature','properties':props.copy(),'geometry':mapping(g.representative_point())})
  unit['boundary']={'url':'/data/italy-geographical-units.geojson','meaning':'geographical_unit','source':source,'license':'not-specified','approx':True,'bbox':list(g.bounds),'note':NOTE}
 report={'source_url':URL,'svg_sha256':SHA,'affine_svg_to_epsg32632':AFFINE,'fit_method':'Powell maximum IoU fit of 11 SVG faces against five known UGA (reference simplified 20m), six parameters; calibration not independent validation.','curve_sampling':'4 samples per SVG curve segment; no extra geographic precision implied','validation_on_unsimplified_reference':validation,'reference_units':list(COLORS),'preserved_gis_units':[v['name'] for v in validation],'repairs':repairs,'license':'not-specified','approx':True}
 fc['reference_map_provenance']=report
 write('web/public/data/italy-geographical-units.geojson',fc);write('content/origins.json',catalog);write('docs/chianti-uga-reference-report.json',report)
 print('Added six georeferenced reference UGA; preserved five GIS geometries')
if __name__=='__main__':build()

"""Read local viewport tiles only; never fetch or prewarm external basemaps."""
import json,math,urllib.request,statistics
from pathlib import Path

def main():
 before=json.loads(Path('.tmp/italy-performance-before.json').read_text());after=json.loads(Path('.tmp/italy-performance-after.json').read_text())
 assert before['status']==after['status']=='complete' and len(before['rows'])==len(after['rows'])==24
 assert before['viewport']==after['viewport'] and before['dpr']==after['dpr']
 rows=[]
 for region,lon,lat,z,source in [('barolo',7.94,44.61,12,'piemonte-mga'),('barbaresco',8.08,44.70,12,'piemonte-mga'),('chianti-classico',11.30,43.55,11,'italy-geographical-units'),('etna',15.02,37.86,11,'etna-contrada-reference')]:
  n=2**z;x=(lon+180)/360*n;y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
  width,height=before['viewport'];total=0;count=0;nonempty=0
  for tx in range(math.floor(x-width/1024),math.floor(x+width/1024)+1):
   for ty in range(math.floor(y-height/1024),math.floor(y+height/1024)+1):
    url=f'http://127.0.0.1:8090/tiles/italy-geography/{source}/{z}/{tx}/{ty}.mvt'
    with urllib.request.urlopen(url) as r:
     assert r.status in (200,204);data=r.read();total+=len(data);count+=1;nonempty+=bool(data)
  original=Path(f'web/public/data/{source}.geojson').stat().st_size
  row={'region':region,'axis_aligned_2d_tile_bytes':total,'tile_requests':count,'nonempty_tiles':nonempty,'previous_full_geojson_bytes':original,'transfer_reduction_percent':round((1-total/original)*100,2),'fps':{}}
  for mode in ['2d','3d']:
   b=[r for r in before['rows'] if r['region']==region and r['mode']==mode];a=[r for r in after['rows'] if r['region']==region and r['mode']==mode]
   assert all(r['settled'] for r in a+b)
   row['fps'][mode]={'before_median':statistics.median(r['renderFPS'] for r in b),'after_median':statistics.median(r['renderFPS'] for r in a),'before_heap_median_bytes':statistics.median(r['heapAfter'] for r in b),'after_heap_median_bytes':statistics.median(r['heapAfter'] for r in a)}
  rows.append(row)
 out={'checked_at':'2026-10-23','viewport':before['viewport'],'dpr':before['dpr'],'runs_per_region_mode':3,'sample_duration_ms':3000,'rows':rows,'before':before,'after':after,'limits':['FPS warm-render samples, not independent cold starts; source tiles and terrain must settle before samples.','JS heap includes main thread only, not GPU/process/worker memory; GC is not forced.','Transfer is an axis-aligned 2D local HTTP tile sample at the benchmark centers, not browser network capture or 3D frustum traffic.','New approximate Etna DOC overview and one producer address were added between runs; not a perfectly isolated experiment.','No mobile physical device or production measurements.']}
 Path('docs/italy-performance-round5.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(rows,ensure_ascii=False,indent=2))
if __name__=='__main__':main()

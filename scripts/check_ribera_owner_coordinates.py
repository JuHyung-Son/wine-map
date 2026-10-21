"""Collect only winery-owned site's structured GeoCoordinates for unlocated entries.
No geocoding, viewport centers, proximity corrections or inferred ownership.
"""
import json,time
from pathlib import Path
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup

def coordinates(obj):
 result=[]
 if isinstance(obj,dict):
  if obj.get('@type')=='GeoCoordinates' and 'latitude' in obj and 'longitude' in obj:
   result.append([float(obj['longitude']),float(obj['latitude'])])
  for v in obj.values():result+=coordinates(v)
 elif isinstance(obj,list):
  for v in obj:result+=coordinates(v)
 return result

if __name__=='__main__':
 root=Path('.data/raw/ribera/owners');root.mkdir(parents=True,exist_ok=True)
 rows=[p for p in json.loads(Path('content/producers.json').read_text()) if p['region']=='ribera' and not p.get('lonlat')]
 def fetch(p):
  report={'id':p['id'],'site':p.get('site',''),'candidates':[],'status':'no-site'}
  if not p.get('site'):return report
  path=root/(p['id']+'.html')
  try:
   if not path.exists():
    with urlopen(Request(p['site'],headers={'User-Agent':'WineGIS research (+https://winegis.com)'}),timeout=15) as r:body=r.read(4_000_000).decode('utf-8',errors='replace')
    path.write_text(body);time.sleep(.3)
   soup=BeautifulSoup(path.read_text(),'html.parser');c=[]
   for s in soup.select('script[type="application/ld+json"]'):
    try:c+=coordinates(json.loads(s.get_text()))
    except (ValueError,TypeError):continue
   report.update(status='checked',candidates=list({tuple(x) for x in c}))
  except Exception as e:report.update(status='fetch-failed',error=str(e))
  return report
 with ThreadPoolExecutor(max_workers=3) as pool:report=list(pool.map(fetch,rows))
 Path('docs/ribera-owner-coordinate-review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print('reviewed',len(report),'with candidates',sum(bool(x['candidates']) for x in report))

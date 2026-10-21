"""Inventory official vineyard evidence for every Ribera directory producer.
Stores research candidates only; never infers ownership or publishes coordinates.
"""
import json,re,time
from pathlib import Path
from urllib.parse import urljoin,urlparse
from urllib.request import Request,urlopen
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup

ROOT=Path('.data/raw/ribera/vineyard-sites')
PATTERN=re.compile(r'viñ|vin[eé]yard|terroir|terru|finca|parcela|pago|vignoble',re.I)
def read(url,path):
 if path.exists():return path.read_text(),url
 with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; WineGIS research; +https://winegis.com)'}),timeout=12) as r:
  content=r.read(3000000).decode('utf-8',errors='replace');final=r.url
 path.write_text(content);return content,final

def collect(p):
 site=p.get('site','');row={'producer_id':p['id'],'site':site,'checked':'2026-10-21','status':'no-official-site','pages':[]}
 if not site or urlparse(site).scheme not in ('http','https'):return row
 folder=ROOT/p['id'];folder.mkdir(parents=True,exist_ok=True)
 def inspect(url,path):
  raw,final=read(url,path);soup=BeautifulSoup(raw,'html.parser')
  for node in soup(['script','style','nav','footer','header']):node.decompose()
  paragraphs=[s.get_text(' ',strip=True) for s in soup.select('h1,h2,h3,p,li')]
  excerpts=list(dict.fromkeys(t for t in paragraphs if PATTERN.search(t) and 25<len(t)<2500))
  links=[]
  for a in soup.select('a[href]'):
   href=urljoin(final,a['href']);label=a.get_text(' ',strip=True)
   if urlparse(href).hostname==urlparse(final).hostname and PATTERN.search(href+' '+label) and href not in links and not href.lower().endswith(('.jpg','.png','.webp','.pdf')):links.append(href)
  row['pages'].append({'url':final,'file':str(path),'excerpts':excerpts[:25]})
  return links
 try:
  links=inspect(site,folder/'home.html')
  for i,url in enumerate(links[:2]):
   try:time.sleep(.3);inspect(url,folder/f'vineyard-{i}.html')
   except Exception as e:row.setdefault('page_errors',[]).append({'url':url,'error':str(e)})
  row['status']='candidate-evidence' if any(p['excerpts'] for p in row['pages']) else 'no-vineyard-evidence-on-checked-pages'
 except Exception as e:row.update(status='fetch-failed',error=str(e))
 return row

if __name__=='__main__':
 ROOT.mkdir(parents=True,exist_ok=True)
 producers=[p for p in json.loads(Path('content/producers.json').read_text()) if p['region']=='ribera']
 results=[];out=Path('docs/ribera-vineyard-source-inventory.json')
 with ThreadPoolExecutor(max_workers=4) as pool:
  for row in pool.map(collect,producers):
   results.append(row);out.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
   print(len(results),row['producer_id'],row['status'],flush=True)

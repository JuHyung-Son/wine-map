"""Download 2025 municipal SIGPAC packages using verified SIGPAC codes, not INE codes."""
import json,re,time
from pathlib import Path
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
BASE='https://ftp.itacyl.es/cartografia/05_SIGPAC/2025_ETRS89/Parcelario_SIGPAC_CyL_Municipios/'
if __name__=='__main__':
 root=Path('.data/raw/ribera/sigpac');root.mkdir(parents=True,exist_ok=True)
 names={'09':'Burgos','40':'Segovia','42':'Soria','47':'Valladolid'};links={}
 for code,province in names.items():
  with urlopen(BASE+province+'/',timeout=40) as r:html=r.read().decode()
  for link in re.findall(r'href="([^\"]+\.zip)"',html):links[link[:5]]=BASE+province+'/'+link
 matches=json.loads(Path('.data/raw/ribera/municipality-name-matches.json').read_text())
 def fetch(m):
  code=m['C_PROVMUN'];url=links[code];p=root/(code+'.zip')
  try:
   if not p.exists():
    with urlopen(url,timeout=90) as r:data=r.read()
    assert data[:2]==b'PK';p.write_bytes(data);time.sleep(.3)
   return {'code':code,'name':m['D_NOMBRE'],'source':url,'file':str(p),'status':'downloaded'}
  except Exception as e:return {'code':code,'source':url,'status':'failed','error':str(e)}
 with ThreadPoolExecutor(max_workers=3) as pool:results=list(pool.map(fetch,matches))
 Path('docs/ribera-sigpac-collection.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
 print('downloaded',sum(x['status']=='downloaded' for x in results),'of',len(matches))

"""Cache public official winery detail pages for evidence-backed enrichment."""
from pathlib import Path
import json,time
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor

if __name__ == '__main__':
    rows=json.loads(Path('docs/ribera-directory-research.json').read_text())['producers']
    root=Path('.data/raw/ribera/details');root.mkdir(parents=True,exist_ok=True)
    def fetch(row):
        path=root/(row['source'].rsplit('/',1)[-1]+'.html')
        try:
            if not path.exists():
                with urlopen(row['source'],timeout=35) as r: raw=r.read().decode('utf-8')
                assert 'field--name-field-bodega' in raw, 'Unexpected detail page'
                path.write_text(raw)
                time.sleep(.4)
            return {'source':row['source'],'file':str(path),'status':'downloaded'}
        except Exception as e:return {'source':row['source'],'status':'failed','error':str(e)}
    with ThreadPoolExecutor(max_workers=3) as pool:results=list(pool.map(fetch,rows))
    Path('docs/ribera-detail-collection.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    print('downloaded',sum(r['status']=='downloaded' for r in results),'failed',sum(r['status']=='failed' for r in results))

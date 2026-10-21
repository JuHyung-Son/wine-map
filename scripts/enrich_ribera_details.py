"""Import structured public facts from cached DO pages. No inferred wine colours.
Run: uv run --with beautifulsoup4 python scripts/enrich_ribera_details.py
"""
import json,re,hashlib
from pathlib import Path
from urllib.parse import urlparse
from bs4 import BeautifulSoup


def parse(raw):
    soup=BeautifulSoup(raw,'html.parser')
    address=soup.select_one('.views--field__address .address')
    locality=soup.select_one('.views--field__address .locality')
    site=soup.select_one('.views--field__web a[href]')
    brands=[]
    for card in soup.select('.marca--card'):
        name=card.select_one('.marca--name')
        if name and name.get_text(' ',strip=True):brands.append(name.get_text(' ',strip=True))
    return {'address':address.get_text(', ',strip=True) if address else '',
            'village':locality.get_text(' ',strip=True) if locality else '',
            'site':site.get('href','') if site else '', 'brands':list(dict.fromkeys(brands))}


if __name__=='__main__':
    path=Path('content/producers.json');producers=json.loads(path.read_text());report=[]
    note='공식 DO 명부에 등록된 브랜드입니다. 빈티지별 뀌베 구성·색상·숙성 구분은 아직 확인하지 않았습니다.'
    for p in producers:
        if p['region']!='ribera':continue
        source=p['sources'][0];raw=Path('.data/raw/ribera/details')/(source.rsplit('/',1)[-1]+'.html')
        if not raw.exists():report.append({'id':p['id'],'status':'detail-unavailable'});continue
        facts=parse(raw.read_text())
        for key in ['address','village','site']:
            if facts[key] and (key!='site' or urlparse(facts[key]).scheme in ('http','https')):p[key]=facts[key]
        existing={w['name'] for w in p['wines']}
        for name in facts['brands']:
            if name in existing:continue
            p['wines'].append({'id':p['id']+'-'+hashlib.sha256(name.encode()).hexdigest()[:12],
                'name':name,'record_kind':'brand','colour':'unknown','source_url':source,'source_type':'official','note':note})
        report.append({'id':p['id'],'status':'structured-facts-imported','brands':len(facts['brands']),'address':bool(facts['address']),'site':bool(facts['site'])})
    assert len({p['id'] for p in producers})==len(producers)
    path.write_text(json.dumps(producers,ensure_ascii=False,indent=2)+'\n')
    Path('docs/ribera-enrichment.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print('details',sum(r['status']=='structured-facts-imported' for r in report),'brand entries',sum(r.get('brands',0) for r in report),'addresses',sum(r.get('address',False) for r in report))

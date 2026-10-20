# /// script
# dependencies = ["beautifulsoup4>=4.12,<5"]
# ///
"""Import explicitly named wines from cached producer-owned pages.

Each HTML file has a JSON sidecar with id, requested_url, url and sha256.
No grape percentages, AVA, ownership, vineyard locations or tasting prose are inferred.
Review the dry-run report before --apply. Existing wines are preserved.
"""
import argparse
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from bs4 import BeautifulSoup

GRAPES = {'Cabernet Sauvignon':'rouge', 'Cabernet Franc':'rouge', 'Chardonnay':'blanc',
 'Pinot Noir':'rouge', 'Pinot Gris':'blanc', 'Pinot Grigio':'blanc', 'Sauvignon Blanc':'blanc',
 'Merlot':'rouge', 'Zinfandel':'rouge', 'Syrah':'rouge', 'Shiraz':'rouge', 'Riesling':'blanc',
 'Viognier':'blanc', 'Grenache Blanc':'blanc', 'Grenache':'rouge', 'Malbec':'rouge',
 'Sangiovese':'rouge', 'Tempranillo':'rouge', 'Gewürztraminer':'blanc', 'Petite Sirah':'rouge',
 'Petit Verdot':'rouge', 'Chenin Blanc':'blanc', 'Albariño':'blanc', 'Mourvèdre':'rouge',
 'Gamay Noir':'rouge', 'Gamay':'rouge', 'Barbera':'rouge', 'Dolcetto':'rouge', 'Nebbiolo':'rouge',
 'Sémillon':'blanc', 'Semillon':'blanc', 'Muscat':'blanc'}
YEAR = r'(?:19[5-9]\d|20[0-2]\d)'
# Collections, visits and packaging are not separate cuvées.
EXCLUDE = re.compile(r'\b(?:pack|bottles?|case|gift|flight|tasting|vertical|pairing|ticket|experience|collection|subscribe|score|points|review|recipe|dinner|availability|contact us|waitlist|releases?|sold out|not yet released|read more|learn more|shop now|add to cart|since|named|magazine|usd|pts|magnum|large formats|can|cans|half bottle|bottling)\b|[%•~]|\$|\?|\d\s*(?:ml|cl|lit[er]+|l)\b', re.I)

def key(s):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())

def host(u): return (urlsplit(u).hostname or '').removeprefix('www.')

def wine_fact(title, structured=False):
    """Only literal product names with an explicit, unambiguous wine colour."""
    if not isinstance(title,str): return None
    title = re.sub(r'\s+', ' ', title).strip()
    if not 8 <= len(title) <= 110 or EXCLUDE.search(title): return None
    if not structured and not (re.match(r'^'+YEAR+r'\b',title) or re.search(r'\b'+YEAR+r'$',title)): return None
    # Some card headings repeat the same prefix twice; do not publish broken names.
    if re.search(r'\b(.{7,}?)\s+\1\b',title,re.I): return None
    grapes = [g for g in GRAPES if re.search(r'\b'+re.escape(g)+r'\b',title,re.I)]
    grapes = [g for g in grapes if not any(g != other and g in other for other in grapes)]
    if not grapes: return None
    colour = {GRAPES[g] for g in grapes}
    if re.search(r'ros[eé]|\bpink\b|white zinfandel',title,re.I): c='rose'
    elif re.search(r'\bwhite pinot noir\b|\bpinot noir blanc\b|\bblanc de noirs\b',title,re.I): c='blanc'
    elif len(colour)==1: c=next(iter(colour))
    else: return None
    # A generic sparkling Pinot Noir name does not establish its colour.
    if re.search(r'\bsparkling|\bbrut',title,re.I) and c=='rouge':return None
    name=re.sub(r'^'+YEAR+r'\s*[-–:]?\s*|\s*[-–:]?\s*'+YEAR+r'$','',title).strip()
    name=re.sub(r'\s*\(Library\)\s*', '', name, flags=re.I).strip(' →➝')
    if re.search(r'\b'+YEAR+r'\b',name):return None
    return {'name':name,'colour':c,'grapes':grapes}

def objects(v):
    if isinstance(v,dict):
        yield v
        for x in v.values():yield from objects(x)
    elif isinstance(v,list):
        for x in v:yield from objects(x)

def extract(html):
    soup=BeautifulSoup(html,'html.parser'); out=[]
    for script in soup.select('script[type="application/ld+json"]'):
        try:doc=json.loads(script.string or script.get_text())
        except (json.JSONDecodeError,TypeError):continue
        for obj in objects(doc):
            if obj.get('@type')=='Product' and (fact:=wine_fact(obj.get('name'),True)):out.append(fact)
    for e in soup.select('h1,h2,h3,h4,h5,h6,a[href]'):
        if e.find_parent(['nav','header','footer']):continue
        if fact:=wine_fact(e.get_text(' ',strip=True)):out.append(fact)
    return list({key(x['name']):x for x in out}.values())

def merge(producers, raw, accessed):
    byid={p['id']:p for p in producers if p['region'] in ('napa','sonoma','willamette')}
    additions=[]; pages=[]
    for path in sorted(raw.glob('*.html')):
        meta_path=path.with_suffix('.json')
        if not meta_path.exists():continue
        meta=json.loads(meta_path.read_text()); p=byid.get(meta.get('id'))
        if not p or meta.get('error'):continue
        url=meta.get('url','')
        if host(url)!=host(p['site']):continue
        data=path.read_bytes();digest=hashlib.sha256(data).hexdigest()
        if digest!=meta['sha256']:raise ValueError(f'Cache digest mismatch: {path.name}')
        facts=extract(data)
        pages.append({'producer':p['id'],'url':url,'sha256':digest,'named_wines':len(facts)})
        def cuvee_key(name):
            k=key(name);brand=key(p['name'])
            return k.removeprefix(brand) if k!=brand else k
        keys={cuvee_key(w['name']) for w in p['wines']}
        for fact in facts:
            if cuvee_key(fact['name']) in keys:continue
            slug=re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD',fact['name']).encode('ascii','ignore').decode().lower()).strip('-')
            wine={'id':p['id']+'-'+slug,**fact,'source_url':url,'source_type':'official'}
            p['wines'].append(wine);keys.add(cuvee_key(fact['name']));additions.append({'producer':p['id'],**wine})
            if url not in p['sources']:p['sources'].append(url)
            p['accessed']=accessed
    return {'accessed':accessed,'pages':pages,'added':additions,
        'limitations':['Named products only; not a complete portfolio. Vintages and packaging are not separate cuvees.',
          'Grapes are literal name mentions, not a complete blend composition. No AVA, ownership or vineyard geometry inferred.']}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--raw',type=Path,required=True);ap.add_argument('--report',type=Path,required=True);ap.add_argument('--apply',action='store_true');args=ap.parse_args()
    content=Path('content/producers.json');ps=json.loads(content.read_text());report=merge(ps,args.raw,date.today().isoformat());args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    if args.apply:content.write_text(json.dumps(ps,ensure_ascii=False,indent=2)+'\n')
    print(f"{len(report['pages'])} owner pages, {len(report['added'])} new wines at {len({r['producer'] for r in report['added']})} producers; applied={args.apply}")
if __name__=='__main__':main()

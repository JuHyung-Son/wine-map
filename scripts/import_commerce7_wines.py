# /// script
# dependencies = ["beautifulsoup4>=4.12,<5"]
# ///
"""Import public winery storefront Wine records, not the authenticated admin API.

The owner's c7-javascript[data-tenant] connects the storefront to the publisher.
Cached /v2/product/for-web responses are obtained without authentication, customer
IDs, cart IDs or personalized queries. Never query private/member-only APIs.
"""
import argparse
from collections import Counter
from datetime import date
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
import re
import unicodedata
from import_us_wines import EXCLUDE, GRAPES, YEAR, host, key, wine_fact

COLOURS={'Red':'rouge','White':'blanc','Rose':'rose','Rosé':'rose'}
# These stores explicitly publish multiple labels. Use only the publisher's
# named brand collections; a shared shopping cart is not producer identity.
COLLECTIONS={
 'roserock-drouhin':{'rr-web'}, 'us-domaine-drouhin-oregon':{'ddo-web'},
 'us-davis-bynum-winery':{'davis-bynum-wines'}, 'us-rodney-strong-vineyards':{'rodney-strong-vineyards'},
 'us-cade-estate-winery':{'cade-website'}, 'us-plumpjack-winery':{'plumpjack-winery-brand-website-'},
 'us-odette-estate-winery':{'odette-winery-brand-website-'},
 'us-aubaine':{'aubaine'}, 'us-lytle-barnett':{'lytle-barnett'},
 'us-landlines-estates':{'landlines'},
 'heitz-cellar':{'heitz-society'}, 'us-haynes-vineyard':{'haynes-vineyard-current-releases'},
 'us-priest-ranch':{'priest-ranch-all-wine'}, 'us-somerston-estate':{'somerston-all-wine'},
}
PACKAGING=re.compile(r'\b(?:showcase|portfolio|bundle|set of|jeroboam|signed|library|sale|shipping|limited offer|landed|box|test|dummy|duplicate|congratulations|thank you|congrats|cheers|gracias|i love you)\b|\d[\d.,]*[\s-]*(?:ml|liters?|l)\b|\d+\s*pts\b',re.I)

def brand_key(name):
    return key(re.sub(r'\b(?:the|vineyards?|winery|wines?|cellars?|estate|family)\b','',name,flags=re.I))

def label_key(w,producer):
    name=key(w['name']).removeprefix(key(producer))
    # Defer potential duplicate label spellings rather than adding fake cuvees.
    name=name.replace('vineyards','').replace('vineyard','')
    grapes=w.get('grapes',[])
    if len(grapes)==1 and key(grapes[0]) not in name:name+=key(grapes[0])
    return name,w['colour']


def belongs_to_brand(product,producer):
    brand=brand_key(producer)
    if len(brand)<4:return False
    labels=[product.get('title',''),str((product.get('metaData') or {}).get('brand') or '')]
    labels.extend(c['title'] for c in product.get('collections',[]))
    return any(brand in key(label) for label in labels)

def product_fact(p):
    if p.get('type')!='Wine' or p.get('webStatus')!='Available':return None
    if p.get('security',{}).get('displayOption')=='Hide Product':return None
    w=p.get('wine') or {}
    if w.get('countryCode') not in (None,'','US'):return None
    title=p.get('title','')
    if not isinstance(title,str) or EXCLUDE.search(title) or PACKAGING.search(title):return None
    variants=p.get('variants',[])
    if variants and not any(v.get('volumeInML')==750 and not re.search(r'pack|bundle|set|case|wood.?box',v.get('title',''),re.I) for v in variants):return None
    name=re.sub(r'^'+YEAR+r'\s*[-–:]?\s*|\s*[-–:]?\s*'+YEAR+r'$','',title).strip(' →➝')
    if not name or len(name)>110 or re.search(r'\b'+YEAR+r'\b',name):return None
    fact=wine_fact(title,True)
    colour=COLOURS.get(w.get('type'))
    if not colour and fact:colour=fact['colour']
    if not colour:return None
    grapes=[]
    for v in w.get('varietals',[]):
        g=v.get('varietal','')
        if g in GRAPES and g not in grapes:grapes.append(g)
    if not grapes and w.get('varietal') in GRAPES:grapes=[w['varietal']]
    if not grapes and fact:grapes=fact['grapes']
    out={'name':name,'colour':colour}
    if grapes:out['grapes']=grapes
    if w.get('type') in ('Sparkling','Champagne') or re.search(r'\bsparkling\b',title,re.I):out['style']='sparkling'
    if w.get('type')=='Dessert':out['style']='sweet'
    return out

def source_vintage(product):
    value=(product.get('wine') or {}).get('vintage')
    if not isinstance(value,int):
        match=re.match(YEAR,product.get('title',''))
        value=int(match[0]) if match else 0
    return value if 1900<=value<=date.today().year else 0

def catalog_products(publisher):
    products=[]
    for page in publisher['pages']:
        path=Path(page['path']);data=path.read_bytes()
        if hashlib.sha256(data).hexdigest()!=page['sha256']:raise ValueError(f'Cache hash changed: {path}')
        products.extend((p,page) for p in json.loads(data)['products'])
    # A generic cuvee must not inherit the oldest library vintage's facts just
    # because the vendor paginates that vintage first.
    return sorted(products,key=lambda pair:source_vintage(pair[0]),reverse=True)

def merge(producers, raw, cache, accessed):
    byid={p['id']:p for p in producers};metas=[json.loads(p.read_text()) for p in raw.glob('*-meta.json')]
    tenant_counts=Counter(m['tenant'] for m in metas);added=[];audit=[]
    avas={key(f['properties']['name']):f['properties']['id'] for f in json.loads(Path('.data/build/ava.geojson').read_text())['features']}
    vineyards=json.loads(Path('content/us-vineyards.json').read_text())
    for m in sorted(metas,key=lambda x:x['id']):
        p=byid[m['id']];owner_path=cache/(p['id']+'.html')
        if p['region'] not in ('napa','sonoma','willamette'):raise ValueError('Unexpected producer')
        owner=owner_path.read_text(errors='replace')
        tenants=set(re.findall(r'data-tenant=[\'"]([^\'"]+)',owner))
        if tenants!={m['tenant']}:raise ValueError('Publisher/tenant evidence changed')
        producer_brand=brand_key(p['name']); tenant_brand=brand_key(m['tenant'].replace('-',' '))
        needs_brand_scope=(tenant_counts[m['tenant']]>1 or not producer_brand or not tenant_brand or
                           not (producer_brand in tenant_brand or tenant_brand in producer_brand))
        owner_meta=json.loads(owner_path.with_suffix('.json').read_text())
        if host(owner_meta.get('url',''))!=host(p['site']):
            audit.append({'producer':p['id'],'status':'redirect_needs_identity_review'});continue
        row={'producer':p['id'],'tenant':m['tenant'],'owner_url':owner_meta['url'],
             'owner_sha256':hashlib.sha256(owner_path.read_bytes()).hexdigest(),'pages':m['pages'],
             'status':'partial_fetch' if m.get('error') else 'brand_scoped' if needs_brand_scope else 'fetched','added':0,'deferred_label_variants':0}
        def cuvee_key(n):
            k=key(n);brand=key(p['name']);return k.removeprefix(brand) if k!=brand else k
        keys={cuvee_key(w['name']) for w in p['wines']}
        labels={label_key(w,p['name']) for w in p['wines']}
        for product,page in catalog_products(m):
            if p['id'] in COLLECTIONS:
                if not (COLLECTIONS[p['id']] & {c['slug'] for c in product.get('collections',[])}):continue
            elif needs_brand_scope and not belongs_to_brand(product,p['name']):continue
            fact=product_fact(product)
            if not fact or cuvee_key(fact['name']) in keys:continue
            if label_key(fact,p['name']) in labels:
                row['deferred_label_variants']+=1
                continue
            appellation=avas.get(key((product.get('wine') or {}).get('appellation') or ''))
            if appellation:fact['appellation']='ava:'+appellation
            refs=[v['id'] for v in vineyards if re.search(r'\b(?:Vineyard|Ranch)\b',v['name'],re.I) and re.search(r'(?<!\w)'+re.escape(v['name'])+r'(?!\w)',product['title'],re.I)]
            if refs:fact['vineyards']=['vineyard:'+v for v in refs]
            slug=re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD',fact['name']).encode('ascii','ignore').decode().lower()).strip('-')
            if not slug:continue
            source_url='https://api.commerce7.com/v2/product/for-web?'+urlencode({'tenantId':m['tenant'],'ids':product['id']})
            wine={'id':p['id']+'-'+slug,**fact,'source_url':source_url,'source_type':'official'}
            p['wines'].append(wine);keys.add(cuvee_key(fact['name']));labels.add(label_key(fact,p['name']));added.append({'producer':p['id'],'source_product_id':product['id'],'source_vintage':source_vintage(product),'catalog_page_url':page['url'],**wine});row['added']+=1
            if page['url'] not in p['sources']:p['sources'].append(page['url'])
            p['accessed']=accessed
        audit.append(row)
    return {'accessed':accessed,'added':added,'publishers':audit,
            'limitations':['Public storefront products only, not a complete producer portfolio.',
             'Vintages/packaging are not separate cuvees; latest available vintage is preferred for newly imported names. Shared tenants need explicit brand review.',
             'No vineyard locations, ownership or blend percentages are inferred.']}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--raw',type=Path,required=True);ap.add_argument('--owner-cache',type=Path,required=True);ap.add_argument('--report',type=Path,required=True);ap.add_argument('--apply',action='store_true');args=ap.parse_args()
    path=Path('content/producers.json');ps=json.loads(path.read_text());report=merge(ps,args.raw,args.owner_cache,date.today().isoformat());args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    if args.apply:path.write_text(json.dumps(ps,ensure_ascii=False,indent=2)+'\n')
    print('new wines',len(report['added']),'producers',len({x['producer'] for x in report['added']}),'applied',args.apply)
if __name__=='__main__':main()

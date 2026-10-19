# /// script
# dependencies = ["beautifulsoup4>=4.12,<5"]
# ///
"""Import factual names/sites from saved public association directories.

No coordinates, prose, wine names, or ownership are inferred. Run with --apply
only after reviewing the candidates/report; existing records are never replaced.
"""
import argparse, hashlib, json, re, unicodedata
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from bs4 import BeautifulSoup

NAPA = 'https://wine.napavintners.com/visit/map'
OREGON = 'https://www.oregonwine.org/wineries/?region=willamette-valley'
SONOMA = 'https://sonomawine.com/sonoma-county-wineries/'

def key(name):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD',name).encode('ascii','ignore').decode().lower())

def clean_url(url):
    p=urlsplit(url)
    if p.scheme not in ('http','https') or not p.netloc: raise ValueError(f'Invalid site: {url}')
    return urlunsplit((p.scheme,p.netloc,p.path,urlencode([(k,v) for k,v in parse_qsl(p.query) if not k.startswith('utm_')]),''))

def parse_napa(html):
    s=BeautifulSoup(html,'html.parser'); rows=[]
    for c in s.select('.map-list-card.winery'):
        a=c.select_one('.map-list-card-title a')
        web=next((x['href'] for x in c.select('.map-list-card-links a') if x.get_text(strip=True)=='Website'),None)
        if not a or not web: raise ValueError('Napa directory structure changed')
        rows.append(dict(name=a.get_text(' ',strip=True),site=clean_url(web),source=clean_url(a['href']),region='napa'))
    if not rows: raise ValueError('No Napa producers')
    return rows

def parse_sonoma(html):
    s=BeautifulSoup(html,'html.parser');rows=[]
    for r in s.select('tr[data-row_id]'):
        cells=r.find_all('td');a=cells[0].find('a')
        if not a: raise ValueError('Sonoma directory structure changed')
        rows.append(dict(name=cells[0].get_text(' ',strip=True),site=clean_url(a['href']),source=SONOMA,region='sonoma'))
    if not rows: raise ValueError('No Sonoma producers')
    return rows

def parse_oregon(html):
    rows=[]
    for c in BeautifulSoup(html,'html.parser').select('article.post-preview--listing'):
        a=c.select_one('h2 a'); icon=c.select_one('i.fa-link')
        if not a: raise ValueError('Oregon directory structure changed')
        website=icon.parent.find('a') if icon else None
        rows.append(dict(name=a.get_text(' ',strip=True),site=clean_url(website['href']) if website else '',source=clean_url(a['href']),region='willamette'))
    if not rows: raise ValueError('No Oregon listings')
    return rows

# These directory rows are venues, events, non-grape businesses, or ambiguous
# combined identities. Keep them in the audit rather than inflating producers.
OREGON_DEFER=set("""3rd of July Firework Show
Acorn to Oak Wine Experience
Alesong Brewing & Blending
Anniversary/Harvest Party
Arborbrook by Cooper Mountain Vineyards
Black Walnut Inn & Vineyard
Evesham Wood & Haden Fig
Hayworth Wine Bar
HiFi Wine Bar
Hudak House
Kathken Vineyards
Lachini Winery & Tasting Bar
McKinlay/Jacob Martin
Oregon Wine LAB and William Rose Wines
Pinot Vista Tasting Lounge
President
SakéOne
Sip & Savor
Spiritopia
Stoller Wine Bar | Newberg
Tasting at Oregon’s Best Wines
The Carlton Winemakers Studio
The Grove: Featuring Montinore Estate & Landlines Estates
Trisaetum Winery & Brixeur Spirits
Troon Vineyard – McMinnville Wine Bar
Willamette Valley Vineyards at Tualatin Estate
Zerba Cellars Dundee""".splitlines())

def defer_reason(row):
    if row['name'] in EXCLUDE: return EXCLUDE[row['name']]
    if not row['site']: return 'No official website in directory; review required'
    if row['region']=='willamette' and (row['name'] in OREGON_DEFER or any(t in row['name'].lower() for t in ('tasting','wine bar','/crick','cathedral ridge winery,','danu wines newberg'))):
        return 'Venue, event, combined identity or non-grape business; producer identity needs review'
    return None

# Reviewed equivalent labels, not fuzzy/domain-based brand merging.
ALIASES={'Far Niente Winery':'Far Niente','Kistler Vineyards':'Kistler',
         'Martinelli Vineyards & Winery':'Martinelli','Brandon Gregory Wines':'Brandon Gregory Estate',
         'Beaux Frères Vineyard & Winery':'Beaux Frères',
         'Flâneur Wines at La Belle Promenade Vineyard':'Flâneur','Sokol Blosser Winery':'Sokol Blosser',
         'Privé Vineyard & Winery':'Privé Vineyard','Six Peaks Winery [Formerly J. Albin Winery]':'Six Peaks Winery'}
# A combined listing cannot establish a single producer identity.
EXCLUDE={'Aperture Cellars / Devil Proof Vineyards':'Combined two-brand listing; separate identities need review'}

def merge(existing, rows, accessed):
    output=list(existing); bykey={key(p['name']):p for p in existing};ids={p['id'] for p in existing}
    audit=[]
    for row in rows:
        reason=defer_reason(row)
        if reason:
            audit.append({**row,'status':'deferred','reason':reason});continue
        identity=key(ALIASES.get(row['name'],row['name']))
        if identity in bykey:
            audit.append({**row,'status':'matched','id':bykey[identity]['id']});continue
        slug=re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD',row['name']).encode('ascii','ignore').decode().lower()).strip('-')
        id='us-'+slug
        if not slug or id in ids:raise ValueError(f'ID collision: {row}')
        p=dict(id=id,name=row['name'],region=row['region'],kind='winery',village='',site=row['site'],sources=[row['source']],source_type='official',accessed=accessed,lonlat=None,wines=[])
        output.append(p);bykey[identity]=p;ids.add(id)
        audit.append({**row,'status':'added','id':id})
    return output,audit

def main():
    p=argparse.ArgumentParser();p.add_argument('--raw',type=Path,required=True);p.add_argument('--content',type=Path,default=Path('content/producers.json'));p.add_argument('--report',type=Path,required=True);p.add_argument('--accessed',required=True);p.add_argument('--apply',action='store_true');a=p.parse_args()
    paths=[a.raw/'napa-map.html',a.raw/'sonoma.html'];rows=parse_napa(paths[0].read_text())+parse_sonoma(paths[1].read_text())
    for i in range(1,37):
        path=a.raw/f'oregon-wv-{i}.html'; paths.append(path); rows.extend(parse_oregon(path.read_text()))
    before=json.loads(a.content.read_text());after,audit=merge(before,rows,a.accessed)
    report={'accessed':a.accessed,'sources':[NAPA,SONOMA,OREGON],'raw_sha256':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in paths},'limitations':['Directory identities only; producer website links are association-provided, not individually crawled.','No new coordinates or wines; existing entries preserved.','Names are original-language proper nouns, not unverified Korean transliterations.','Region is a directory navigation association, not ownership or an exclusive production location.'],'rows':audit,'added':len(after)-len(before)}
    a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    if a.apply:a.content.write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'rows':len(rows),'added':report['added'],'deferred':sum(x['status']=='deferred' for x in audit),'applied':a.apply}))
if __name__=='__main__':main()

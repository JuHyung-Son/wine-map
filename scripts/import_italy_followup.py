# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Apply reviewed follow-up evidence after import_italy_content.py. Local only."""
import collections, hashlib, json, re, unicodedata
from pathlib import Path
from shapely.geometry import shape, mapping
ROOT=Path('.data/raw/italy/collection')
def read(p):return json.loads(Path(p).read_text())
def write(p,v):Path(p).parent.mkdir(parents=True,exist_ok=True);Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def norm(v):return ''.join(c for c in unicodedata.normalize('NFKD',v).casefold() if c.isalnum())
def source(url,name):return {'url':url,'name':name,'type':'official','accessed':'2026-10-22'}
def winekey(w):return (w.get('appellation',''),norm(re.sub(r'\b(?:Barbaresco|Barolo|DOCG)\b','',w['name'],flags=re.I)))
producers=read('content/producers.json'); ps={p['id']:p for p in producers};catalog=read('content/origins.json');origins={o['id']:o for o in catalog['origins']}
inputs={};changes=collections.Counter()
def evidence(p):
 inputs[str(p)]=hashlib.sha256(p.read_bytes()).hexdigest();return read(p)
# Published association address points, never vineyard GPS/ownership.
for row in evidence(ROOT/'piemonte/followup/all-enoteca-producer-candidates.json')['producers']:
 assert row['verified_origins'] and set(row['verified_origins'])<={'barolo','barbaresco'}
 p=ps.get(row['id'])
 if p is None:
  p={'id':row['id'],'name':row['name'],'region':'barolo' if 'barolo' in row['verified_origins'] else 'barbaresco','kind':'winery','village':'','site':row['official_website'] or row['source_url'],'sources':[row['source_url']],'source_type':'official','accessed':'2026-10-22','lonlat':None,'wines':[]}
  producers.append(p);ps[p['id']]=p;changes['new_producers']+=1
 assert p['region'] in ('barolo','barbaresco')
 c=row.get('winery_coordinate')
 if c:
  lon,lat=c['coordinates']; assert 6<lon<19 and 35<lat<48 and c['not_vineyard']
  p.update(lonlat=[lon,lat],coord_src='official-directory',coord_evidence=c['source_url'])
  p['site']=row['official_website'] or p['site'];changes['piemonte_directory_coordinates']+=1
 seen={winekey(w) for w in p['wines']}
 for w in row['wines']:
  q={'id':w['id'],'name':w['name'],'colour':'rouge','appellation':'origin:'+w['origin'],'source_url':w['source_url'],'source_type':'official','note':'공식 자료에서 확인한 뀌베입니다. 생산 여부와 지리 표기는 자료에 기재된 시점·빈티지에 한정됩니다.'}
  if winekey(q) in seen:continue
  if re.search(r'\bRiserva\b',w['name'],re.I):q['wine_terms']=['Riserva']
  # Literal catalogue label mention only, not an ownership or parcel match.
  matches=[u for u in catalog['units'] if u['origin_id']==w['origin'] and re.search(r'(?<!\w)'+re.escape(u['name'])+r'(?!\w)',w['name'],re.I)]
  matches=[u for u in matches if not any(u['name']!=v['name'] and u['name'].lower() in v['name'].lower() for v in matches)]
  if matches:q['geographical_units']=[u['id'] for u in matches]
  assert not any(q['id']==v['id'] for p2 in producers for v in p2['wines'])
  p['wines'].append(q);seen.add(winekey(q));changes['new_wines']+=1
# Additional denomination identities never inherit the DOCG navigation area's meaning.
igt=evidence(ROOT/'chianti/followup/igt-origins.json')
igt.append({'id':'terre-siciliane','name':'Terre Siciliane','source_url':'https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/23264'})
origin_names={'Chianti Classico':'chianti-classico','Etna':'etna'}
for r in igt:
 id=r['id'].removeprefix('it-').removesuffix('-igt');origin_names[r['name']]=id
 if id not in origins:
  o={'id':id,'country':'IT','region_id':'etna' if id=='terre-siciliane' else 'chianti-classico','name':r['name'],'designation':'IGT','geography':{'term':'IGP / PGI','description':'별도의 지리적 표시 원산지입니다. 함께 표시되는 DOCG·DOC 산지나 생산자 위치와 같은 경계가 아닙니다.'},'wine':{'terms':[],'description':'와인별 원산지는 공식 상품 자료에 명시된 표기를 따릅니다. 미확인 빈티지나 포도밭의 인증을 보장하지 않습니다.'},'units_status':'not_collected','boundary':None,'sources':[source(r['source_url'],r['name']+' · Disciplinare')]}
  catalog['origins'].append(o);origins[id]=o
note='공식 자료에서 확인한 뀌베입니다. 생산 여부와 지리 표기는 자료에 기재된 시점·빈티지에 한정됩니다.'
unknown_note='공식 자료에서 상품을 확인했지만, 원산지 표기는 빈티지별 차이 또는 근거 부족으로 비워 두었습니다.'
def add_wine(pid,id,name,origin,url,colour='rouge',terms=(),geo=()):
 p=ps[pid];old=next((w for w in p['wines'] if w['id']==id),None)
 if old:return old
 w={'id':id,'name':name,'colour':colour,'source_url':url,'source_type':'official','note':note if origin else unknown_note}
 if origin:w['appellation']='origin:'+origin
 if terms:w['wine_terms']=list(terms)
 if geo:w['geographical_units']=list(geo)
 p['wines'].append(w);changes['new_wines']+=1;return w
chi=evidence(ROOT/'chianti/followup/followup-candidates.json')
matches=evidence(ROOT/'chianti/followup/producer-matches-final.json');aliases={}
for r in matches:
 if r.get('directory_id'):aliases[r['catalog_id']]=r['directory_id']
 elif r['status']=='verified_catalog_separate_record_no_forced_directory_merge':
  id=r['catalog_id']
  if id not in ps:
   p={'id':id,'name':r['catalog_name'],'region':'chianti-classico','kind':'winery','village':'','site':r['website'],'sources':[r['catalog_url']],'source_type':'official','accessed':'2026-10-22','lonlat':None,'wines':[]}
   producers.append(p);ps[id]=p;changes['new_producers']+=1
for w in chi['wines']:
 pid=aliases.get(w['producer_id'],w['producer_id']);origin=origin_names.get(w['origin'])
 if pid not in ps or not origin:continue
 geo=[u['id'] for u in catalog['units'] if u['origin_id']==origin and norm(u['name'])==norm(w.get('uga') or '')]
 add_wine(pid,w['id'],w['catalog_name'],origin,w['source_url'],{'Rosso':'rouge','Bianco':'blanc','Rosato':'rose'}.get(w.get('wine_color'),'unknown'),w['terms'],geo)
# Etna products with insufficient or vintage-dependent denomination remain searchable, unclassified.
etna=evidence(ROOT/'etna/bulk-candidates.json');follow={w['id']:w for w in evidence(ROOT/'etna/followup/wine-origin-followup.json')}
for w in etna['wines']:
 r=follow.get(w['id'],w);origin=origin_names.get(r.get('appellation')) if r.get('designation') in ('DOC','IGT','IGP') else None
 terms=[]
 if origin=='etna':
  if 'Superiore' in r['terms'] and r['style']=='Bianco':terms.append('Bianco Superiore')
  if 'Riserva' in r['terms'] and r['style']=='Rosso':terms.append('Rosso Riserva')
 add_wine(r['producer'],r['id'],r['name'],origin,r['sources'][0],{'Rosso':'rouge','Bianco':'blanc','Rosato':'rose'}.get(r['style'],'unknown'),terms)
for r in evidence(ROOT/'etna/followup/directory-enrichment.json'):
 if r['producer_id']=='etna-directory-le-fonti':
  ps[r['producer_id']]['site']=r['source_url'] # Directory links a different, Tuscan homonym.
 elif r['official_website']:ps[r['producer_id']]['site']=r['official_website']
for r in evidence(ROOT/'etna/followup/producer-locations-confirmed.json'):
 # Accommodation/contact-only destinations are not mislabeled as winery markers.
 if r['place_kind'] not in ('winery','cellar','winery_tasting','passopisciaro_winery','producer_olive_and_wine_facility','producer_facility'):continue
 p=ps[r['producer_id']];p.update(lonlat=r['lonlat'],coord_src='google-maps' if 'google' in r['coordinate_kind'] else 'official',coord_evidence=r['source_url'])
for r in evidence(ROOT/'piemonte/followup/supplemental-winery-coordinates.json'):
 ps[r['producer_id']].update(lonlat=r['coordinates'],coord_src='official-directory',coord_evidence=r['source_url'])
# Correct the one merged legal list name; retained IDs keep existing wine joins stable.
patches=evidence(ROOT/'piemonte/followup/mga-name-resolution.json')
for r in patches['patches']:
 u=next((u for u in catalog['units'] if u['origin_id']==r['origin'] and norm(u['name']) in {norm(r['raw_name']),norm(r.get('name',''))}),None)
 if not u:
  raw=next((v for v in evidence(ROOT/'piemonte/bulk-candidates.json')['geographic_units'] if norm(v['name'])==norm(r['raw_name'])),None)
  if not raw:continue
  u={'id':raw['id'],'name':raw['name'],'kind':'MGA','origin_id':raw['origin'],'boundary':None,'sources':[source(v['url'],'Consorzio / MASAF · MGA') for v in raw['sources']]}
  catalog['units'].append(u)
 if r['action']=='split':
  for name in r['names']:
   id='barolo-mga-'+norm(name)
   if not any(x['id']==id for x in catalog['units']):catalog['units'].append({**u,'id':id,'name':name,'sources':u['sources']+[source(patches['source_url'],'Consorzio · GIS')]})
  assert not any(u['id'] in w.get('geographical_units',[]) for p in producers for w in p['wines'])
  catalog['units'].remove(u)
 elif r['action']=='correct_display':u['name']=r['name']
# Named vineyards are a separate catalog from legal geographic units and OSM land use.
named=read('content/us-vineyards.json');ns={v['id']:v for v in named}
def add_vineyard(id,name,region,url,pid=None,note_text='생산자 자료에 명시된 밭·구획입니다. 위치와 소유 경계는 확인하지 않았습니다.'):
 id='named-'+id
 if id not in ns:
  v={'id':id,'name':name,'region':region,'source':'official','source_url':url,'accessed':'2026-10-22','note':note_text,'geometry_ids':[]}
  if pid:v.update(producer=ps[pid]['name'],producer_id=pid)
  named.append(v);ns[id]=v
 return id
links=evidence(ROOT/'chianti/followup/vineyard-wine-links.json')
for v in chi['vineyards']+links['additional_vineyards']:
 add_vineyard(v['id'],v['name'],'chianti-classico',v['source_url'],v['producer_id'])
for w in links['additional_wines']:
 add_wine(w['producer_id'],w['id'],w['name'],origin_names.get(w['origin']),w['source_url'],terms=w['terms'])
def join_vineyard(w,id,url,relationship='grape_source',vintage=None):
 ref='vineyard:named-'+id
 if ref not in w.setdefault('vineyards',[]):w['vineyards'].append(ref)
 v=ns['named-'+id]
 if url!=v['source_url'] and url not in v.setdefault('additional_sources',[]):v['additional_sources'].append(url)
 # These are grape-source links, never ownership. Multi-plot and vintage evidence stays explicit.
 w['note']=(unknown_note+' ' if not w.get('appellation') else '')+'공식 자료에 명시된 포도 원료 밭 연결입니다. 여러 밭이 연결된 와인은 블렌드이며, 전체 밭의 소유권이나 모든 빈티지를 뜻하지 않습니다.'
 if vintage:w['note']+=' '+str(vintage)+' 빈티지의 근거입니다.'
ws={w['id']:w for p in producers for w in p['wines']}
for r in links['links']:
 if r['relationship']=='named_growing_zone_contributor':continue # growing zones are not individual vineyards
 assert r['wine_id'] in ws and 'named-'+r['vineyard_id'] in ns
 join_vineyard(ws[r['wine_id']],r['vineyard_id'],r['source_url'],r['relationship'],','.join(map(str,r['vintages'])) or None)
for r in evidence(ROOT/'etna/followup/named-vineyard-catalog.json'):
 add_vineyard(r['id'],r['name'],'etna',r['sources'][0],r['producer'])
 for wid in r['wine_ids']:
  assert wid in ws
  join_vineyard(ws[wid],r['id'],r['sources'][0])
for r in evidence(ROOT/'piemonte/followup/verified-wine-vigna-links.json')['links']:
 if r['producer_id'] not in ps:
  names={'cavallotto':'Cavallotto','conterno-fantino':'Conterno Fantino','domenico-clerico':'Domenico Clerico'}
  p={'id':r['producer_id'],'name':names[r['producer_id']],'region':r['origin'],'kind':'winery','village':'','site':r['source_url'],'sources':[r['source_url']],'source_type':'official','accessed':'2026-10-22','lonlat':None,'wines':[]}
  ps[p['id']]=p;producers.append(p);changes['new_producers']+=1
 p=ps[r['producer_id']]
 # Match full published label (or its Vigna name) only within the already identified producer.
 candidates=[w for w in p['wines'] if winekey(w)==('origin:'+r['origin'],winekey({'name':r['wine_name']})[1])]
 if not candidates:candidates=[w for w in p['wines'] if norm(r['registered_name']) in norm(w['name']) and ('Riserva' in w['name'])==('Riserva' in r['wine_name'])]
 if len(candidates)==1:w=candidates[0]
 else:
  id='it-wine-'+p['id']+'-'+norm(r['wine_name'])
  w=add_wine(p['id'],id,r['wine_name'],r['origin'],r['source_url'],terms=['Riserva'] if 'Riserva' in r['wine_name'] else [])
 w['geographical_units']=[u['id'] for u in catalog['units'] if u['origin_id']==r['origin'] and norm(u['name']) in {norm(n) for n in r['mga_names']}]
write('content/us-vineyards.json',named)
# Confirmed CC zone: public GIS + identical 2011/2023 article 3 boundary wording.
comparison=evidence(ROOT/'chianti/followup/boundary-text-comparison.json')
assert comparison['similarity']==1 and comparison['changes']==[]
fc=evidence(ROOT/'chianti/chianti-classico-boundary.candidate.geojson')
assert len(fc['features'])==1
f=fc['features'][0];g=shape(f['geometry']);assert g.is_valid and g.area>0
url='https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip'
bsource=source(url,'Regione Toscana · Zone di produzione vini')
f['properties'].update(D_DO='Chianti Classico DOCG',label='',source_url=url,license='CC-BY-4.0',meaning='appellation',approx=False)
write('web/public/data/chianti-classico-boundary.geojson',fc)
origins['chianti-classico']['boundary']={'url':'/data/chianti-classico-boundary.geojson','meaning':'appellation','source':bsource,'license':'CC-BY-4.0','approx':False,'bbox':list(g.bounds)}
# Only UGA whose legal definitions can be exactly formed from official GIS.
fc=evidence(ROOT/'chianti/followup/chianti-uga-five.geojson');features=[]
colors=['#c66d4d','#4d9276','#a583b2','#c49b3f','#658eb7']
for i,f in enumerate(fc['features']):
 p=f['properties'];unit=next(u for u in catalog['units'] if u['origin_id']=='chianti-classico' and norm(u['name'])==norm(p['name']))
 g=shape(f['geometry']);assert g.is_valid and g.area>0
 unit['boundary']={'url':'/data/italy-geographical-units.geojson','meaning':'geographical_unit','source':source(p['source_url'],'Regione Toscana · Ambiti Amministrativi'),'license':'CC-BY-4.0','approx':False,'bbox':list(g.bounds)}
 p.update(id=unit['id'],origin_id='chianti-classico',name=unit['name'],kind='UGA',color=colors[i],meaning='geographical_unit')
 features.append(f)
 anchor=g.representative_point();features.append({'type':'Feature','properties':p.copy(),'geometry':mapping(anchor)})
write('web/public/data/italy-geographical-units.geojson',{'type':'FeatureCollection','features':features})
# Public BDTRE communes are administrative context, not a substitute for the full DOCG area.
communes=evidence(ROOT/'piemonte/followup/partial-production-area-six-communes.geojson')
for region in ('barolo','barbaresco'):
 rows=[]
 for f in communes['features']:
  if f['properties']['origin']!=region:continue
  g=shape(f['geometry']);assert g.is_valid and g.area>0
  f['properties']['label']=f['properties']['name']+' · Comune'
  rows.extend([f,{'type':'Feature','properties':f['properties'].copy(),'geometry':mapping(g.representative_point())}])
 assert len(rows)==6
 write('web/public/data/'+region+'-municipalities.geojson',{'type':'FeatureCollection','features':rows})
write('content/origins.json',catalog);write('content/producers.json',producers)
italian=[p for p in producers if p['region'] in ('barolo','barbaresco','chianti-classico','etna')]
report={'checked_at':'2026-10-22','inputs':inputs,'changes':dict(changes),'producers':len(italian),'wines':sum(len(p['wines']) for p in italian),'winery_coordinates':sum(bool(p.get('lonlat')) for p in italian),'administrative_commune_boundaries':6,'geographical_unit_names':len(catalog['units']),'appellation_boundaries':sum(bool(o['boundary']) for o in catalog['origins']),'geographical_unit_boundaries':len(features)//2,'named_vineyards':sum(v['region'] in ('barolo','barbaresco','chianti-classico','etna') for v in named),'vineyard_wine_links':sum(len(w.get('vineyards',[])) for p in italian for w in p['wines']),'unclassified_wines':sum(not w.get('appellation') for p in italian for w in p['wines']),'limits':['UGA polygons are legal geographical units, not cadastral vineyard suitability or ownership.','Six UGA and Etna legal polygons remain uncollected; Piemonte MGA vectors are held for unresolved reuse rights/CRS; full DOCG zones use the separate licensed Piemonte importer.','Named vineyards have no verified geometry; source relations never infer ownership.']}
write('docs/italy-followup-import-report.json',report);print(json.dumps(report,ensure_ascii=False,indent=2))

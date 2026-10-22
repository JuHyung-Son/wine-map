"""Import reviewed Italian collection candidates. No network or production writes.
python3 scripts/import_italy_content.py --input .data/raw/italy/collection
Unknown origin, ambiguous producer matches and unverified geography stay research-only.
"""
import argparse, collections, hashlib, json, unicodedata
from pathlib import Path

def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',s).casefold() if c.isalnum())
def read(p): return json.loads(p.read_text())
def write(p,v): p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def source(url,name): return dict(name=name,url=url,type='official',accessed='2026-10-22')

def main(root):
    data={k:read(root/k/'bulk-candidates.json') for k in ('piemonte','chianti','etna')}
    catalog=read(Path('content/origins.json'))
    # Stable names preserve pre-existing source-backed IDs, not producer ownership links.
    old={(u['origin_id'],norm(u['name']),norm(u.get('municipality',''))):u['id'] for u in catalog['units']}
    units=[u for u in catalog['units'] if u['origin_id']=='chianti-classico']; aliases={}
    for u in data['piemonte']['geographic_units']:
        if u['status']!='official_list_extracted': continue
        id=old.get((u['origin'],norm(u['name']),''),u['id']);aliases[u['id']]=id
        units.append(dict(id=id,origin_id=u['origin'],name=u['name'],kind='MGA',boundary=None,sources=[source(s['url'],'Consorzio · '+u['origin']+' · MGA') for s in u['sources']]))
    for u in data['etna']['geographical_units']:
        id=old.get(('etna',norm(u['name']),norm(u['municipality'])),old.get(('etna',norm(u['name']),''),u['id']));aliases[u['id']]=id
        units.append(dict(id=id,origin_id='etna',name=u['name'],municipality=u['municipality'],kind='Contrada',boundary=None,sources=[source(u['legal_evidence'],'DOC Etna · Disciplinare 28/02/2023 · Allegato')]))
    assert len({u['id'] for u in units})==len(units)
    catalog['units']=units
    for o in catalog['origins']:
        if o['id'] in ('barolo','barbaresco','chianti-classico','etna'):
            o['units_status']='complete' if o['id'] in ('chianti-classico','etna') else 'partial'
    unit_names={(u['origin_id'],norm(u['name'])):u['id'] for u in units}
    imported=[]
    note='공식 자료에서 확인한 뀌베입니다. 생산 여부와 지리 표기는 자료에 기재된 시점·빈티지에 한정됩니다.'
    def producer(id,name,region,urls,site='',point=None,evidence=''):
        p=dict(id=id,name=name,region=region,kind='winery',village='',site=site or urls[0],sources=urls,source_type='official',accessed='2026-10-22',lonlat=point,wines=[])
        if point: p.update(coord_src='official',coord_evidence=evidence)
        imported.append(p);return p
    def wine(id,name,origin,url,colour='unknown',terms=(),geo=(),style=''):
        w=dict(id=id,name=name,colour=colour,appellation='origin:'+origin,source_url=url,source_type='official',note=note)
        if terms:w['wine_terms']=list(terms)
        if geo:w['geographical_units']=list(dict.fromkeys(geo))
        if style:w['style']=style
        return w
    for p in data['piemonte']['producers']:
        urls=list(dict.fromkeys(s['url'] for s in p['sources']))
        region='barolo' if 'barolo' in p['verified_origins'] else 'barbaresco'
        q=producer(p['id'],p['name'],region,urls)
        for w in p['wines']:
            geo=[aliases[u['unit_id']] for u in w.get('geographic_units',[]) if u['unit_id'] in aliases]
            q['wines'].append(wine(w['id'],w['name'],w['origin'],w['sources'][0]['url'],'rouge',w['regulatory_terms'],geo))
    ps={}
    for p in data['chianti']['producers']:
        point=p.get('coordinates') if p.get('coordinate_status')=='official_unique_directory_marker_not_independently_geocoded' else None
        evidence=p['directory_source'] if point else ''
        ps[p['id']]=producer(p['id'],p['name'],'chianti-classico',[p['source_url']],p.get('website',''),point,evidence)
        if point: ps[p['id']]['coord_src']='official-directory'
    for w in data['chianti']['wines']:
        if not w.get('runtime_candidate'):continue
        assert w['origin']=='Chianti Classico' and w['designation']=='DOCG' and w['producer_id'] in ps
        geo=[unit_names['chianti-classico',norm(w['uga'])]] if w.get('uga') else []
        ps[w['producer_id']]['wines'].append(wine(w['id'],w['catalog_name'],'chianti-classico',w['source_url'],'rouge',w['terms'],geo))
    ps={}
    for p in data['etna']['producers']:
        ps[p['id']]=producer(p['id'],p['name'],'etna',p['sources'],p.get('website',''),p.get('lonlat'),p.get('coord_evidence',''))
    vineyard_evidence={v['id']:v for v in data['etna']['vineyard_evidence']}
    for w in data['etna']['wines']:
        if w['designation']!='DOC' or w['appellation']!='Etna':continue
        terms=[]
        if 'Superiore' in w['terms'] and w['style']=='Bianco':terms.append('Bianco Superiore')
        if 'Riserva' in w['terms'] and w['style']=='Rosso':terms.append('Rosso Riserva')
        geo=[]
        for ref in w.get('source_vineyard_evidence',[]):
            geo.extend(aliases[g] for g in vineyard_evidence[ref].get('geographical_units',[]) if g in aliases)
        ps[w['producer']]['wines'].append(wine(w['id'],w['name'],'etna',w['sources'][0],{'Rosso':'rouge','Bianco':'blanc','Rosato':'rose'}.get(w['style'],'unknown'),terms,geo,'sparkling' if 'Metodo Classico' in w['terms'] else ''))
    assert len({p['id'] for p in imported})==len(imported),'duplicate producer identity'
    allw=[w for p in imported for w in p['wines']]
    assert len({w['id'] for w in allw})==len(allw),'duplicate wine identity'
    assert len(imported)>=400 and len(allw)>=700, 'bulk scope regression'
    existing=read(Path('content/producers.json'))
    ids={p['id'] for p in imported}
    for p in existing:
        if p['id'] in ids: assert p['region'] in ('barolo','barbaresco','chianti-classico','etna'), 'unrelated producer ID collision'
    write(Path('content/producers.json'),[p for p in existing if p['id'] not in ids]+imported)
    write(Path('content/origins.json'),catalog)
    report=dict(checked_at='2026-10-22',input_sha256={k:hashlib.sha256((root/k/'bulk-candidates.json').read_bytes()).hexdigest() for k in data},producers=len(imported),wines=len(allw),winery_coordinates=sum(p['lonlat'] is not None for p in imported),geographical_units=len(units),by_origin=dict(collections.Counter(w['appellation'] for w in allw)),legal_geometry=0,notes=['Same-name annata/Riserva/Gran Selezione label styles are separate wines; vintages and bottle sizes are not.', 'Directory-only producers have no inferred wines or vineyard ownership.', 'Unmatched producer aliases, unknown/unsupported origin wines, spelling issues and unverified vineyard positions remain in research candidates.'])
    write(Path('docs/italy-import-report.json'),report);print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--input',type=Path,default=Path('.data/raw/italy/collection'));main(p.parse_args().input)

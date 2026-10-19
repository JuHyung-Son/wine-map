"""Merge TTB's 19 Sonoma AVAs into the existing AVA dataset, preserving shared IDs."""
import copy
from datetime import datetime, timezone
import json
import urllib.parse
from pathlib import Path
from fetch_ava_sources import LAYER, request_json, validate_geometry

CATALOG = {'Sonoma Valley':'9.29','Los Carneros':'9.32','Green Valley of Russian River Valley':'9.57','Chalk Hill':'9.52','Alexander Valley':'9.53','Russian River Valley':'9.66','Knights Valley':'9.76','Northern Sonoma':'9.70','Sonoma Mountain':'9.102','Sonoma Coast':'9.116','Bennett Valley':'9.142','Rockpile':'9.173','Fountaingrove District':'9.250','Pine Mountain-Cloverdale Peak':'9.220','Moon Mountain District Sonoma County':'9.231','Fort Ross-Seaview':'9.221','Petaluma Gap':'9.261','West Sonoma Coast':'9.283','Dry Creek Valley':'9.64'}

def merge(base, raw):
    if raw.get('exceededTransferLimit'):raise ValueError('Truncated Sonoma response')
    base=copy.deepcopy(base)
    found={}
    for f in raw['features']:
        p=f['properties']; name=p['Name'].strip()
        if name not in CATALOG or p['Status']!='Established' or p['CFR_Section'].strip()!='27 CFR '+CATALOG[name]:raise ValueError('Unreviewed Sonoma AVA')
        validate_geometry(f['geometry'])
        if name in found:
            # TTB currently publishes two identical West Sonoma Coast features.
            if found[name]['geometry']!=f['geometry']:raise ValueError('Conflicting duplicate AVA')
            continue
        found[name]=copy.deepcopy(f)
    if found.keys()!=CATALOG.keys():raise ValueError('Missing Sonoma AVA')
    existing={f['id']:f for f in base['features']}
    for name,f in found.items():
        cfr=CATALOG[name]; id='ava-'+cfr.replace('.','-')
        if id in existing:
            p=existing[id]['properties'];p['regions']=list(dict.fromkeys([p['region'],'sonoma']))
            continue
        f['id']=id;f['properties'].update(id=id,name=name,region='sonoma',cfr=cfr,source_url='https://www.ecfr.gov/current/title-27/section-'+cfr,source_type='official')
        base['features'].append(f)
    base['provenance']['sonoma_source']=LAYER
    base['provenance']['sonoma_accessed']=datetime.now(timezone.utc).isoformat()
    return base

def main():
    # Counties is an upstream descriptive field; the reviewed name/CFR list is the contract.
    q={'where':"Status='Established' AND Counties LIKE '%Sonoma%'",'outFields':'*','returnGeometry':'true','outSR':4326,'f':'geojson'}
    raw=request_json(LAYER+'/query?'+urllib.parse.urlencode(q))
    raw['features']=[f for f in raw['features'] if f['properties']['Name'].strip() in CATALOG]
    p=Path('.data/build/ava.geojson');result=merge(json.loads(p.read_text()),raw)
    Path('.data/raw/ava/sonoma.geojson').write_text(json.dumps(raw))
    p.write_text(json.dumps(result))
    print('19 Sonoma AVAs, Los Carneros shared without duplicate identity')
if __name__=='__main__':main()

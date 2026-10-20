"""Join Napa County's current, PDDL-licensed winery registration points by name.

Only PROD/PRODMD sites are eligible. These points identify winery registrations,
not vineyards, tasting-room reservations, property boundaries or ownership.
Existing coordinates and ambiguous identities are preserved.
"""
import argparse
from collections import defaultdict, Counter
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlencode

LAYER='https://services1.arcgis.com/Ko5rxt00spOfjMqj/arcgis/rest/services/Wineries_NapaCo_Public/FeatureServer/0'
ITEM='https://napacounty.maps.arcgis.com/home/item.html?id=2db1acd33d2e4187b5ff44310ca3983d'

def identity(n):
    n=unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode()
    return re.sub('[^a-z0-9]','',re.sub(r'\b(?:winery|vineyards?|and)\b','',n,flags=re.I).lower())

def merge(producers, data, accessed):
    byname=defaultdict(list);sites=defaultdict(list);rows=[]
    for p in producers:
        if p['region']=='napa':byname[identity(p['name'])].append(p)
    for f in data['features']:
        if f['properties']['Status'] in ('PROD','PRODMD'):sites[identity(f['properties']['Name'])].append(f)
    for f in data['features']:
        props=f['properties'];name=identity(props['Name']);matches=byname[name]
        row={'objectid':props['OBJECTID'],'name':props['Name'],'permit_status':props['Status']}
        if props['Status'] not in ('PROD','PRODMD'):row['status']='not_in_production'
        elif not name or len(matches)!=1 or len(sites[name])!=1:row['status']='unmatched_or_ambiguous_name'
        else:
            p=matches[0];row['producer']=p['id']
            if p.get('lonlat'):row['status']='existing_location_preserved'
            else:
                g=f['geometry'];point=g['coordinates'][:2]
                if g['type']!='Point' or not (-123<point[0]<-122 and 38<point[1]<39):raise ValueError('Unexpected county geometry')
                evidence=LAYER+'/query?'+urlencode({'objectIds':props['OBJECTID'],'outFields':'Name,Status,StreetAddr','outSR':4326,'f':'pjson'})
                p.update(lonlat=point,coord_src='napa-county',coord_evidence=evidence,accessed=accessed)
                if props.get('StreetAddr'):p['address']=props['StreetAddr']
                row.update(status='located',point=point,source_url=evidence)
        rows.append(row)
    return {'accessed':accessed,'source_url':ITEM,'layer_url':LAYER,'license':'PDDL-1.0',
            'license_url':'https://opendatacommons.org/licenses/pddl/1-0/',
            'meaning':'Napa County winery registration points, not vineyard or ownership boundaries.',
            'counts':dict(Counter(r['status'] for r in rows)),'rows':rows}

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--raw',type=Path,required=True);ap.add_argument('--report',type=Path,required=True);ap.add_argument('--apply',action='store_true');args=ap.parse_args()
    path=Path('content/producers.json');ps=json.loads(path.read_text());report=merge(ps,json.loads(args.raw.read_text()),date.today().isoformat());report['sha256']=hashlib.sha256(args.raw.read_bytes()).hexdigest();args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    if args.apply:path.write_text(json.dumps(ps,ensure_ascii=False,indent=2)+'\n')
    print(report['counts'],'applied',args.apply)
if __name__=='__main__':main()

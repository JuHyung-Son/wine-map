"""Select reviewed public location candidates without geocoding or ownership inference.

Input: [{id, candidates:[{source, point, url, name}], association_points:[...]}].
Association coordinates only corroborate, and are never imported as coordinates.
Conflicting locations without independent support are left unresolved.
"""
import argparse
from collections import Counter
from datetime import date
import json
import math
from pathlib import Path

ORDER = {'wikidata':0,'official':1,'osm':2}

def distance(a,b):
    return math.hypot((a[0]-b[0])*math.cos(math.radians(a[1]))*111195,(a[1]-b[1])*111195)

def choose(row):
    candidates=[c for c in row['candidates'] if c['source'] in ORDER and
                -124.5<c['point'][0]<-121.5 and 37.9<c['point'][1]<46.2 and c['url'].startswith('https://')]
    anchors=row.get('association_points',[])
    eligible=[]
    for c in candidates:
        # Independent publications may identify different venues or contain errors.
        agrees=any(distance(c['point'],p)<500 for p in anchors)
        corroborated=any(x['source']!=c['source'] and distance(x['point'],c['point'])<250 for x in candidates)
        conflict=any(distance(x['point'],c['point'])>500 for x in candidates) or bool(anchors and not agrees)
        if not conflict or agrees or corroborated:eligible.append(c)
    if not eligible:return None
    eligible.sort(key=lambda c:ORDER[c['source']])
    # Never choose arbitrarily between distant locations from the same publisher.
    best=eligible[0]
    if any(c['source']==best['source'] and distance(c['point'],best['point'])>500 for c in eligible):return None
    return best

def apply(producers, rows, accessed):
    byid={p['id']:p for p in producers};audit=[]
    for row in rows:
        p=byid[row['id']]
        if p['region'] not in ('napa','sonoma','willamette'):raise ValueError('Unexpected producer region')
        chosen=choose(row)
        status='no_candidate' if not row['candidates'] else 'conflicting_or_invalid'
        if p.get('lonlat'):status='preserved'
        elif chosen:
            p.update(lonlat=chosen['point'],coord_src=chosen['source'],coord_evidence=chosen['url'],accessed=accessed)
            status='located'
        audit.append({**row,'status':status,'selected':chosen if status=='located' else None})
    return {'accessed':accessed,'counts':dict(Counter(r['status'] for r in audit)),
        'meaning':'Representative producer/winery location, not a vineyard, planting, property or ownership boundary.',
        'osm_license':'ODbL-1.0; © OpenStreetMap contributors',
        'rows':audit}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--candidates',type=Path,required=True);p.add_argument('--report',type=Path,required=True);p.add_argument('--apply',action='store_true');args=p.parse_args()
    path=Path('content/producers.json');producers=json.loads(path.read_text());report=apply(producers,json.loads(args.candidates.read_text()),date.today().isoformat());args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    if args.apply:path.write_text(json.dumps(producers,ensure_ascii=False,indent=2)+'\n')
    print(report['counts'],'applied=',args.apply)
if __name__=='__main__':main()

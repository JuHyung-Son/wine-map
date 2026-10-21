"""Apply manually reviewed Google Maps places, never search-result camera centers.
Run: python3 scripts/import_ribera_google_coordinates.py
Review ledger retains official and Google evidence separately.
"""
import json,re
from pathlib import Path
from urllib.parse import urlparse

def place_coordinates(url):
    parsed=urlparse(url)
    if parsed.scheme!='https' or parsed.netloc not in ('www.google.com','google.com') or not parsed.path.startswith('/maps/place/'):
        raise ValueError('Not a Google Maps place URL')
    match=re.search(r'!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)',url)
    if not match:raise ValueError('Missing place coordinates; @ camera cannot be used')
    lat,lon=map(float,match.groups())
    if not (-180<=lon<=180 and -90<=lat<=90):raise ValueError('Invalid coordinates')
    return [lon,lat]

def main():
    path=Path('content/producers.json');producers=json.loads(path.read_text())
    by_id={p['id']:p for p in producers}
    reviews=json.loads(Path('docs/ribera-google-maps-review.json').read_text())
    changed=0
    for r in reviews:
        if r['status']!='verified-place':continue
        p=by_id[r['id']]
        assert p['region']=='ribera' and r['match_evidence'] and r['accessed']
        coords=place_coordinates(r['source_url'])
        assert coords==r['lonlat']
        assert not p.get('lonlat') or (p.get('coord_src')=='google-maps' and p['lonlat']==coords), 'Do not overwrite independently located producers'
        changed+=not bool(p.get('lonlat'))
        p.update(lonlat=coords,coord_src='google-maps',coord_evidence=r['source_url'])
    path.write_text(json.dumps(producers,ensure_ascii=False,indent=2)+'\n')
    print('New locations:',changed,'Ribera located:',sum(bool(p.get('lonlat')) for p in producers if p['region']=='ribera'))

if __name__=='__main__':main()

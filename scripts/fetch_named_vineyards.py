"""Fetch explicitly named California vineyards from OSM, not winery geocodes."""
import json
import urllib.parse
import urllib.request
from pathlib import Path
from datetime import datetime, timezone
QUERY='[out:json][timeout:120];nwr[landuse=vineyard][name](38.0,-123.6,39.1,-122.0);out geom;'
def main():
    url='https://overpass-api.de/api/interpreter'
    req=urllib.request.Request(url,data=urllib.parse.urlencode({'data':QUERY}).encode(),headers={'User-Agent':'WineGIS/1.0 (https://winegis.com)'})
    with urllib.request.urlopen(req,timeout=150) as r:data=json.load(r)
    if 'remark' in data or not data.get('elements'):raise ValueError('Incomplete Overpass response')
    data['provenance']={'source_url':url,'query':QUERY,'accessed':datetime.now(timezone.utc).isoformat(),'license':'ODbL-1.0'}
    path=Path('.data/raw/named-vineyards/california-osm.json')
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(data))
    print(len(data['elements']),'named OSM features; build filters the supported regions')
if __name__=='__main__':main()

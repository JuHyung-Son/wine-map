"""Fetch public sub-AVA sources. No owner/person attributes are retained."""
import hashlib
import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT=Path(".data/raw/us-vineyards")
LAYER="https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0"
PBF="https://download.geofabrik.de/north-america/us/oregon-261017.osm.pbf"
WHERE="is_active=1 AND crop_list='GRAPE, WINE'"

def get(url, params=None):
    if params:url+="?"+urllib.parse.urlencode(params)
    with urllib.request.urlopen(url,timeout=180) as r:return json.load(r)

def main():
    ROOT.mkdir(parents=True,exist_ok=True)
    meta=get(LAYER,{"f":"json"})
    (ROOT/"napa-fields-metadata.json").write_text(json.dumps(meta))
    count=get(LAYER+"/query",{"f":"json","where":WHERE,"returnCountOnly":"true"})["count"]
    fs=[]
    for offset in range(0,count,1000):
        result=get(LAYER+"/query",{"f":"geojson","where":WHERE,"outFields":"objectid_1,crop_list,is_active",
            "outSR":4326,"orderByFields":"objectid_1","resultRecordCount":1000,"resultOffset":offset})
        fs.extend(result["features"])
    if len(fs)!=count or len({f["properties"]["objectid_1"] for f in fs})!=count:raise ValueError("Incomplete field download")
    (ROOT/"napa-fields.geojson").write_text(json.dumps({"type":"FeatureCollection","features":fs}))
    pbf=ROOT/"oregon-261017.osm.pbf"
    # This dated snapshot is deliberate, never a silent fallback to older data.
    if not pbf.exists():
        partial=pbf.with_suffix(".part")
        urllib.request.urlretrieve(PBF,partial)
        partial.rename(pbf)
    expected=urllib.request.urlopen(PBF+".md5",timeout=60).read().decode().split()[0]
    actual=hashlib.md5(pbf.read_bytes()).hexdigest()
    if expected!=actual:raise ValueError("Oregon PBF checksum mismatch")
    (ROOT/"manifest.json").write_text(json.dumps({"accessed":datetime.now(timezone.utc).isoformat(),
        "napa":{"url":LAYER,"where":WHERE,"count":count},
        "willamette":{"url":PBF,"md5":actual,"license":"ODbL-1.0"}},indent=2))
    print("Downloaded and validated",count,"Napa fields and",pbf.stat().st_size,"Oregon PBF bytes")
if __name__=="__main__":main()

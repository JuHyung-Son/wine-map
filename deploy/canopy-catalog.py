# /// script
# requires-python = ">=3.12"
# ///
"""Resolve canopy-targets.json against IGN. Metadata only; no point-cloud downloads."""
import argparse,hashlib,json,time,urllib.parse,urllib.request
from pathlib import Path

def latest(features):
    out={}
    for f in features:
        p=f["properties"];key=p["coordonnees_nw"]
        if key not in out or p["date_edition"]>out[key]["properties"]["date_edition"]:out[key]=f
    return out

def run(args):
    if args.self_test:
        a={"properties":{"coordonnees_nw":"1-2","date_edition":"2025"}}
        b={"properties":{"coordonnees_nw":"1-2","date_edition":"2026"}}
        assert latest([a,b,a])=={"1-2":b}
        print("latest edition self-test passed");return
    targets=json.loads(args.targets.read_text())
    result={"version":1,"license":"Licence Ouverte 2.0","publisher":"IGN","marginMeters":targets["marginMeters"],"regions":{}}
    for region,keys in targets["regions"].items():
        pairs=[tuple(map(int,k.split("-"))) for k in keys]
        bbox=[min(x for x,y in pairs)*1000,(min(y for x,y in pairs)-1)*1000,(max(x for x,y in pairs)+1)*1000,max(y for x,y in pairs)*1000]
        cache_key=hashlib.sha256(json.dumps(bbox).encode()).hexdigest()[:12]
        found={};start=0;matched=None
        while matched is None or start<matched:
            cache=args.cache/f"{region}-{cache_key}-{start}.json"
            if cache.exists():data=json.loads(cache.read_text())
            else:
                p={"SERVICE":"WFS","VERSION":"2.0.0","REQUEST":"GetFeature","TYPENAMES":"IGNF_LIDAR-HD_METADONNEE:metadata","COUNT":1000,"STARTINDEX":start,"OUTPUTFORMAT":"application/json","SRSNAME":"urn:ogc:def:crs:OGC:1.3:CRS84","BBOX":",".join(map(str,bbox))+",EPSG:2154","SORTBY":"coordonnees_nw,date_edition"}
                url="https://data.geopf.fr/wfs/ows?"+urllib.parse.urlencode(p)
                with urllib.request.urlopen(url,timeout=90) as r:data=json.load(r)
                if "features" not in data:raise ValueError("IGN response is not a feature collection")
                cache.parent.mkdir(parents=True,exist_ok=True);cache.write_text(json.dumps(data))
                time.sleep(.25)
            matched=int(data["numberMatched"])
            if not data["features"] and start<matched:raise ValueError("Truncated metadata response")
            found=latest(list(found.values())+data["features"])
            start+=len(data["features"])
            print(region,start,matched,flush=True)
        available={k:found[k] for k in keys if k in found and found[k]["properties"].get("url_npl") and found[k]["properties"].get("url_mnt")}
        result["regions"][region]={"requested":len(keys),"available":available,"missing":[k for k in keys if k not in available]}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n")
    print(json.dumps({r:{"requested":d["requested"],"available":len(d["available"]),"missing":len(d["missing"])} for r,d in result["regions"].items()}))
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--targets",type=Path,default=Path(".data/build/canopy-targets.json"))
    p.add_argument("--cache",type=Path,default=Path(".tmp/canopy-expansion/catalog-pages"))
    p.add_argument("--output",type=Path,default=Path(".data/build/canopy-catalog.json"))
    p.add_argument("--self-test",action="store_true")
    run(p.parse_args())

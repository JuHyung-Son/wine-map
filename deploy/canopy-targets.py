# /// script
# requires-python = ">=3.12"
# dependencies = ["pyshp>=3,<4", "shapely>=2,<3", "pyproj==3.8.0"]
# ///
"""Inventory 1 km Lambert-93 cells around registered vineyards and châteaux.
No raw LiDAR download or production writes. Run from the repository root.
"""
import argparse
import json
import math
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely.geometry import Point, Polygon, GeometryCollection, box
from shapely import make_valid, prepare

def cells(geom, margin):
    g=make_valid(geom).buffer(margin)
    if g.is_empty: return set()
    prepare(g)
    x0,y0,x1,y1=g.bounds
    return {(x,y+1) for x in range(math.floor(x0/1000),math.floor(x1/1000)+1)
                   for y in range(math.floor(y0/1000),math.floor(y1/1000)+1)
                   if g.intersects(box(x*1000,y*1000,(x+1)*1000,(y+1)*1000))}

def run(args):
    if args.self_test:
        assert cells(Point(1500,1500),100)=={(1,2)}
        assert cells(Point(1000,1000),100)=={(0,1),(0,2),(1,1),(1,2)}
        assert cells(GeometryCollection(),500)==set()
        assert cells(Polygon([(1100,1100),(1200,1200),(1100,1100),(1100,1100)]),50)
        print("target grid self-test passed");return
    burg=json.loads(Path(".data/build/climats.json").read_text())["entries"]
    bx=json.loads(Path(".data/build/bordeaux.json").read_text())
    ld=json.loads(Path(".data/build/lieuxdits.json").read_text())["entries"]
    if args.scope=="grand-cru":
        burg=[e for e in burg if e["grade"]=="grand"]
        bx={"entries":[],"chateaux":[]}
        ld=[]
    allowed={"burgundy":set(e["app"] for e in burg),"bordeaux":set(e["official"] for e in bx["entries"])}
    allowed={k:v for k,v in allowed.items() if v}
    target={k:set() for k in allowed}
    records={k:0 for k in allowed}
    source=next(Path(".data/raw/aoc").glob("*.shp"))
    # Source is Lambert-93, not lon/lat. Refuse accidental use of another CRS.
    from pyproj import CRS
    assert CRS.from_wkt(source.with_suffix(".prj").read_text()).to_epsg()==2154
    with shapefile.Reader(source) as reader:
        for record in reader.iterRecords():
            a=record.as_dict()
            if a["type_prod"]!="Vins":continue
            for region,names in allowed.items():
                if a["app"] not in names:continue
                if region=="burgundy" and str(a["insee"])[:2] not in ("21","71","89"):continue
                raw=reader.shape(record.oid)
                offsets=list(raw.parts)+[len(raw.points)]
                # This is a collection footprint, not a new vineyard boundary.
                # Include interior rings conservatively; malformed/zero-area
                # INAO rings must not abort the whole inventory.
                geom=GeometryCollection([Polygon(raw.points[a:b]) for a,b in zip(offsets,offsets[1:]) if b-a>=4])
                target[region].update(cells(geom,args.margin))
                records[region]+=1
    project=Transformer.from_crs(4326,2154,always_xy=True)
    # Named cadastral parcels may extend beyond the INAO polygon. Include their
    # bounding rectangles conservatively rather than silently dropping them.
    for e in ld:
        w,s,east,n=e["bbox"]
        corners=[project.transform(x,y) for x,y in [(w,s),(w,n),(east,s),(east,n)]]
        target["burgundy"].update(cells(box(min(p[0] for p in corners),min(p[1] for p in corners),max(p[0] for p in corners),max(p[1] for p in corners)),args.margin))
    missing=[]
    for e in bx["chateaux"]:
        if not e.get("lonlat"):
            missing.append(e["id"]);continue
        target["bordeaux"].update(cells(Point(*project.transform(*e["lonlat"])),args.margin))
    out={"version":1,"marginMeters":args.margin,"scope":args.scope,"climatIds":[e["id"] for e in burg],"sources":{"inao":str(source),"climats":len(burg),"lieuxdits":len(ld),"bordeauxAocs":len(bx["entries"]),"chateaux":len(bx["chateaux"])},"sourceRecords":records,"missingChateauCoordinates":missing,"regions":{r:[f"{x:04d}-{y:04d}" for x,y in sorted(ts)] for r,ts in target.items()}}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps({"tiles":{r:len(v) for r,v in target.items()},"missingChateauCoordinates":missing}))
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--scope",choices=["all","grand-cru"],default="all")
    p.add_argument("--margin",type=int,default=500)
    p.add_argument("--output",type=Path,default=Path(".data/build/canopy-targets.json"))
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if not 0<=a.margin<=5000:p.error("margin must be 0..5000 metres")
    run(a)

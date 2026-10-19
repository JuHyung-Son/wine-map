# /// script
# dependencies = ["osmium==4.3.1", "shapely==2.1.2"]
# ///
"""Build separate, attributed sub-AVA layers; never infer ownership or vineyard names."""
import hashlib
import json
from pathlib import Path
import osmium
from shapely.geometry import shape, mapping
from shapely import make_valid
from shapely.ops import unary_union

RAW = Path(".data/raw/us-vineyards")
OUT = Path(".data/build/us-vineyards")
NAPA = "https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0"
OSM = "https://download.geofabrik.de/north-america/us/oregon-261017.osm.pbf"

def build_feature(geometry, props):
    g = shape(geometry)
    repaired = not g.is_valid
    if repaired:
        g = make_valid(g)
        print("Repaired geometry", props["id"])
    if g.geom_type not in ("Polygon", "MultiPolygon") or g.is_empty or not g.is_valid:
        raise ValueError(f"Invalid vineyard geometry: {props['id']}")
    p = g.representative_point()
    return {"type":"Feature","id":props["id"],"geometry":mapping(g),
            "properties":{**props,"geometry_repaired":repaired,"bbox":list(g.bounds),"center":[p.x,p.y]}}

def write(region, features, provenance):
    if not features or len({f["id"] for f in features}) != len(features):
        raise ValueError("Empty or duplicate vineyard dataset")
    OUT.mkdir(parents=True, exist_ok=True)
    data={"type":"FeatureCollection","features":features,"provenance":provenance}
    (OUT / f"{region}.geojson").write_text(json.dumps(data,ensure_ascii=False,separators=(",",":")))
    print(region, len(features), "named", sum(bool(f["properties"]["name"]) for f in features))

def is_vineyard_name(name):
    # OSM also tags whole AVAs as landuse=vineyard; they are not individual vineyards.
    return not name.strip().upper().endswith(" AVA")

def main():
    ava=json.loads(Path(".data/build/ava.geojson").read_text())
    regions={region:unary_union([shape(f["geometry"]) for f in ava["features"] if f["properties"]["region"]==region]) for region in ["napa","willamette","sonoma"]}
    now=json.loads((RAW/"manifest.json").read_text())["accessed"]
    fs=[]
    for f in json.loads((RAW/"napa-fields.geojson").read_text())["features"]:
        p=f["properties"]
        if p["crop_list"] != "GRAPE, WINE" or p["is_active"] != 1:raise ValueError("Unexpected crop/status")
        if not shape(f["geometry"]).intersects(regions["napa"]):continue
        fs.append(build_feature(f["geometry"],{"id":f"napa-field-{p['objectid_1']}","name":"","region":"napa","source":"napa-county","source_url":NAPA,"accessed":now[:10]}))
    named_path=Path(".data/raw/named-vineyards/california-osm.json")
    named=json.loads(named_path.read_text()) if named_path.exists() else None
    if named:
        for e in named["elements"]:
            # Nodes cannot establish a planting boundary; relations need ring assembly.
            if e["type"]!="way" or e.get("nodes",[])[0:1]!=e.get("nodes",[])[-1:]:continue
            if not is_vineyard_name(e["tags"]["name"]):continue
            geometry={"type":"Polygon","coordinates":[[[p["lon"],p["lat"]] for p in e["geometry"]]]}
            if not shape(geometry).intersects(regions["napa"]):continue
            fs.append(build_feature(geometry,{"id":f"osm-way-{e['id']}","name":e["tags"]["name"],"region":"napa","source":"osm","source_url":f"https://www.openstreetmap.org/way/{e['id']}","accessed":named["provenance"]["accessed"][:10]}))
    write("napa",fs,{"source_url":NAPA,"accessed":now,"query":"is_active=1 AND crop_list='GRAPE, WINE'","meaning":"Registered fields, not surveyed planting, cadastral, ownership, or AVA boundaries","license_url":NAPA,"sha256":hashlib.sha256((RAW/"napa-fields.geojson").read_bytes()).hexdigest(),"named_vineyards":named["provenance"] if named else None,"attribution":"© OpenStreetMap contributors","named_vineyards_license_url":"https://opendatacommons.org/licenses/odbl/1-0/"})
    fs=[]
    if named:
        for e in named["elements"]:
            if e["type"] != "way" or not e.get("nodes") or e["nodes"][0] != e["nodes"][-1]:continue
            if not is_vineyard_name(e["tags"]["name"]):continue
            geometry={"type":"Polygon","coordinates":[[[p["lon"],p["lat"]] for p in e["geometry"]]]}
            g=shape(geometry)
            # Shared AVAs do not establish which county a vineyard belongs to.
            # Avoid duplicating sites already assigned to Napa's layer.
            if not g.intersects(regions["sonoma"]) or g.intersects(regions["napa"]):continue
            fs.append(build_feature(geometry,{"id":f"osm-way-{e['id']}","name":e["tags"]["name"],"region":"sonoma","source":"osm","source_url":f"https://www.openstreetmap.org/way/{e['id']}","accessed":named["provenance"]["accessed"][:10]}))
    write("sonoma",fs,{**named["provenance"],"attribution":"© OpenStreetMap contributors","license_url":"https://opendatacommons.org/licenses/odbl/1-0/","meaning":"Named community-mapped vineyards; incomplete, not ownership boundaries"})
    pbf=RAW/"oregon-261017.osm.pbf"
    factory=osmium.geom.GeoJSONFactory()
    fs=[]
    class Vineyards(osmium.SimpleHandler):
        def area(self,a):
            if a.tags.get("landuse") != "vineyard" or not is_vineyard_name(a.tags.get("name","")):return
            geometry=json.loads(factory.create_multipolygon(a))
            if not shape(geometry).intersects(regions["willamette"]):return
            kind="way" if a.from_way() else "relation"
            fs.append(build_feature(geometry,{"id":f"osm-{kind}-{a.orig_id()}","name":a.tags.get("name",""),"region":"willamette","source":"osm","source_url":f"https://www.openstreetmap.org/{kind}/{a.orig_id()}","accessed":now[:10]}))
    Vineyards().apply_file(str(pbf),locations=True)
    write("willamette",fs,{"source_url":OSM,"accessed":now,"license":"ODbL-1.0","license_url":"https://opendatacommons.org/licenses/odbl/1-0/","attribution":"© OpenStreetMap contributors","snapshot":"2026-10-17","sha256":hashlib.sha256(pbf.read_bytes()).hexdigest(),"meaning":"Community-mapped vineyards; incomplete and not ownership boundaries"})
if __name__=="__main__":main()

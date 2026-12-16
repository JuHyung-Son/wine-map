# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/import_galicia_producers.py galicia-v2.kml municipios.geojson

Download the second input from the following IGN España collection (CC-BY 4.0):
https://api-features.ign.es/collections/administrativeunit/items?f=json&limit=500&offset=0&bbox=-8.83,41.87,-6.92,42.80&nationallevelname=Municipio
"""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

from shapely.geometry import Point, shape

from build_galicia import KML, OUT, slug

PRODUCERS = OUT.parents[2] / "content/producers.json"
IGN = "https://api-features.ign.es/collections/administrativeunit"
EXPERT = {"title": "Simone's picks", "credit": KML["source"].replace(" and ", " & "), "url": KML["source_url"]}
NS = {"": "http://www.opengis.net/kml/2.2"}


def wineries(kml, municipios):
    areas = [(f["properties"], shape(f["geometry"]))
             for f in json.loads((OUT / "galicia-boundary.geojson").read_text())["features"]
             if f["geometry"]["type"] in ("Polygon", "MultiPolygon")]
    towns = [(f["properties"]["nameunit"], shape(f["geometry"]))
             for f in json.loads(municipios.read_text())["features"]
             if f["properties"]["nationallevelname"] == "Municipio" and f["properties"]["codnut2"] == "ES11"]
    folder, = ET.parse(kml).findall(".//Folder[name='Explore']/Folder[name='Wineries']", NS)
    marks = folder.findall("Placemark", NS)
    if len(marks) != 57:
        raise ValueError("Recheck Galicia V.2 selection")
    ids, points = set(), set()
    for mark in marks:
        name = mark.findtext("name", namespaces=NS).strip()
        key = re.sub("[^a-z0-9]+", "-", slug(name)).strip("-")
        coords, = mark.findall("Point/coordinates", NS)
        lon, lat = (round(float(v), 7) for v in coords.text.strip().split(",")[:2])
        if not key or key in ids or (lon, lat) in points:
            raise ValueError(f"Missing or duplicate winery: {name}")
        if not (-9.02 < lon < -6.65 and 41.76 < lat < 42.98):
            raise ValueError(f"Check longitude/latitude: {name}")
        ids.add(key)
        points.add((lon, lat))
        point = Point(lon, lat)
        # Strict interior only. A winery location does not prove DO membership.
        hits = [p for p, area in areas if area.contains(point)]
        villages = [town for town, area in towns if area.contains(point)]
        if len(hits) != 1 or len(villages) != 1:
            raise ValueError(f"{name}: {len(hits)} DOs, {len(villages)} municipalities")
        area = hits[0]
        print(name, villages[0], area["name"], lon, lat, sep="\t")
        yield {
            "id": "galicia-" + key, "region": "galicia", "kind": "winery", "name": name,
            "village": villages[0], "location_area": area["name"], "expert_pick": EXPERT,
            "sources": list(dict.fromkeys([EXPERT["url"], IGN, area["source_url"]])),
            "source_type": "secondary", "accessed": "2026-12-16",
            "lonlat": [lon, lat], "coord_src": "expert-map", "coord_evidence": EXPERT["url"], "wines": [],
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kml", type=Path)
    parser.add_argument("municipios", type=Path)
    args = parser.parse_args()
    rows = list(wineries(args.kml, args.municipios))
    existing = json.loads(PRODUCERS.read_text())
    kept = [p for p in existing if not (p["region"] == "galicia" and p.get("expert_pick") == EXPERT)]
    if {p["id"] for p in kept} & {p["id"] for p in rows}:
        raise ValueError("Producer ID collision")
    result = json.dumps(kept + rows, indent=2, ensure_ascii=False) + "\n"
    tmp = PRODUCERS.with_suffix(".json.tmp")
    tmp.write_text(result)
    tmp.replace(PRODUCERS)


if __name__ == "__main__":
    main()

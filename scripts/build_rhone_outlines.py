# /// script
# dependencies = ["shapely==2.1.2", "pyshp==2.3.1", "pyproj==3.7.2"]
# ///
"""Build display-only unified Rhône contours from exterior-ring vertices. Original INAO fill/parcel tiles are never changed.
Run after rebuilding rhone.json: uv run scripts/build_rhone_outlines.py
"""
import json
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely import concave_hull
from shapely.geometry import GeometryCollection, MultiLineString
from shapely.ops import transform

SOURCE = Path(".data/raw/aoc/2026-10-12_delim-parcellaire-aoc-shp")
INDEX = Path(".data/build/rhone.json")
SOURCE_URL = "https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao"


def display_outline(geometries):
    # Five-metre simplification bounds input cost; the hull is a cartographic summary, not an AOC boundary.
    reduced = [g.simplify(5, preserve_topology=True) for g in geometries]
    hull = concave_hull(GeometryCollection(reduced), ratio=0.12, allow_holes=False)
    if hull.is_empty or hull.geom_type != "Polygon" or not hull.is_valid:
        raise ValueError("Could not build a valid unified display outline")
    return hull.exterior


def build():
    index = json.loads(INDEX.read_text())
    entries = {e["denom_id"]: e for e in index["entries"] if e["denom_id"] and e.get("bbox")}
    groups = {key: [] for key in entries}
    reader = shapefile.Reader(str(SOURCE), encoding="utf-8")
    for i, record in enumerate(reader.iterRecords(fields=["type_prod", "id_denom"])):
        record = record.as_dict()
        key = str(record["id_denom"])
        if record["type_prod"] == "Vins" and key in groups:
            raw = reader.shape(i)
            # Hull input uses raw ring vertices, not a guessed repair of invalid INAO holes.
            ends = [*raw.parts, len(raw.points)]
            rings = []
            for a, b in zip(ends, ends[1:]):
                ring = raw.points[a:b]
                signed_area = sum(p[0]*q[1]-q[0]*p[1] for p,q in zip(ring,ring[1:]))
                if len(ring) >= 4 and signed_area < 0:
                    rings.append(ring)
            if rings:
                groups[key].append(MultiLineString(rings))
    convert = Transformer.from_crs(2154, 4326, always_xy=True).transform
    features = []
    for key, geometries in groups.items():
        if not geometries:
            raise ValueError(f"Missing source geometry: {entries[key]['name']}")
        outline = transform(convert, display_outline(geometries))
        coords = [[round(x, 6), round(y, 6)] for x, y in outline.coords]
        features.append({
            "type": "Feature",
            "properties": {
                "id": entries[key]["id"], "c": entries[key]["category"], "approx": True,
                "meaning": "display-summary", "method": "concave-hull-ratio-0.12",
                "source_url": SOURCE_URL,
            },
            "geometry": {"type": "LineString", "coordinates": coords},
        })
        print(entries[key]["name"], len(coords), flush=True)
    index["outlines"] = {"type": "FeatureCollection", "features": features}
    temp = INDEX.with_suffix(".json.tmp")
    temp.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))
    temp.replace(INDEX)
    print(f"Display-only contours: {len(features)}; {INDEX.stat().st_size} bytes")


if __name__ == "__main__":
    build()

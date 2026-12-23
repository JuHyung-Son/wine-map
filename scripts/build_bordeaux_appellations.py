# /// script
# dependencies = ["shapely==2.1.2", "pyshp==2.3.1", "pyproj==3.7.2"]
# ///
"""Simplified Gironde appellation polygons for the map and for geocode checks.

The parcel tiles stay the precise outline. This file only adds:
- an exclusive fill for each drawn district, the district minus the village AOCs
  that sit on it, so those fills do not stack
- an outline and a transparent hit polygon for appellations the parcel tiles
  leave out (Bordeaux, Bordeaux Supérieur, and the other undrawn names)

Sainte-Foy has no geometry in the public export and is not invented here.
These polygons are a display and containment reference, not the legal plan.

    uv run scripts/build_bordeaux_appellations.py \
      --shp /tmp/inao/shp/2026-11-30_delim-parcellaire-aoc-shp \
      --index /tmp/bordeaux.json \
      --out web/public/data/bordeaux-appellations.geojson \
      --containment /tmp/bordeaux-containment.geojson
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely.geometry import Polygon, mapping, shape
from shapely.ops import transform, unary_union

SOURCE_URL = "https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao"
SOURCE_FILE = "2026-11-30-delim-parcellaire-aoc-shp.zip"
# Metres. Districts stay close to the parcels. The three regional names cover
# the same Gironde ground, so their transparent hit area can be much coarser.
def display_tolerance(entry: dict) -> int:
    # Regional names and undrawn parents are hit targets; outer_limit draws their line.
    # Drawn districts stay closer to the parcels so the exclusive wash meets them.
    if entry["tier"] == 0:
        return 900
    if not entry.get("drawn"):
        return 160
    return 70
# The exclusive wash tucks a few metres under the village fill.
TUCK_M = 40
MIN_SLIVER_M2 = 2000
# An undrawn parent is thousands of scattered parcels. Its line is the outer limit
# of the ground they share, so gaps up to twice this (roads, villages, woods) close up.
LIMIT_GAP_M = 300
MIN_LIMIT_M2 = 500_000
# The line is on screen from z10 to z18: stay near its own width at z14.
LIMIT_TOLERANCE_M = 12


def round_coords(value, digits=5):
    if isinstance(value, (list, tuple)):
        return [round_coords(item, digits) for item in value]
    return round(value, digits)


def as_geojson(geom, to_wgs, digits=5) -> dict:
    projected = transform(to_wgs.transform, geom)
    data = mapping(projected)
    data["coordinates"] = round_coords(data["coordinates"], digits)
    return data


def clean(geom, metres: int):
    if geom is None or geom.is_empty:
        return None
    if not geom.is_valid:
        geom = geom.buffer(0)
    geom = geom.simplify(metres, preserve_topology=True)
    if geom.is_empty:
        return None
    return geom


def drop_slivers(geom):
    if geom.geom_type == "Polygon":
        return geom if geom.area >= MIN_SLIVER_M2 else None
    if geom.geom_type == "MultiPolygon":
        kept = [part for part in geom.geoms if part.area >= MIN_SLIVER_M2]
        if not kept:
            return None
        return unary_union(kept)
    return geom


def outer_limit(geom):
    """Outline of the ground an appellation covers. Tracing every parcel instead, simplified by
    160-900 m, crossed the vineyards with thousands of straight chords."""
    ground = geom.buffer(LIMIT_GAP_M, quad_segs=4).buffer(-LIMIT_GAP_M, quad_segs=4)
    # Woods and villages inside the limit are the parcel tiles' job; as rings here they were round blobs.
    parts = [Polygon(part.exterior) for part in getattr(ground, "geoms", [ground]) if part.area >= MIN_LIMIT_M2]
    return unary_union(parts).simplify(LIMIT_TOLERANCE_M, preserve_topology=True).boundary


def feature(entry: dict, role: str, geom, to_wgs) -> dict:
    return {
        "type": "Feature",
        "properties": {
            "id": entry["id"],
            "t": entry["tier"],
            "s": entry["tier"] * 10,
            "r": entry["region"],
            "role": role,
            "name": entry["name"],
            "source": SOURCE_URL,
            "source_file": SOURCE_FILE,
            "note": "Simplified INAO reference polygons. Not the legal boundary.",
        },
        "geometry": as_geojson(geom, to_wgs, 4 if entry["tier"] == 0 and role != "outline" else 5),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--shp", type=Path, required=True)
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--containment", type=Path, required=True)
    args = parser.parse_args()

    index = json.loads(args.index.read_text())
    by_official = {entry["official"]: entry for entry in index["entries"]}
    groups: dict[str, list] = {entry["id"]: [] for entry in index["entries"]}
    unknown: set[str] = set()
    reader = shapefile.Reader(str(args.shp), encoding="utf-8")
    fields = ["type_prod", "denom", "app", "insee"]
    matched = 0
    for i, record in enumerate(reader.iterRecords(fields=fields)):
        row = record.as_dict()
        if row.get("type_prod") != "Vins" or not str(row.get("insee") or "").startswith("33"):
            continue
        official = row.get("denom") or row.get("app") or ""
        entry = by_official.get(official)
        if not entry:
            unknown.add(official)
            continue
        raw = reader.shape(i)
        if not raw.points:
            continue
        geom = shape(raw.__geo_interface__)
        if geom.is_empty:
            continue
        groups[entry["id"]].append(geom)
        matched += 1
    print(f"gironde parcels matched {matched}; unknown denominations {sorted(unknown)}")

    unions = {}
    merged = {}
    containment_geoms = {}
    for entry in index["entries"]:
        parts = groups[entry["id"]]
        if not parts:
            print(f"no geometry {entry['id']}")
            continue
        # Simplify pieces before the union so a regional appellation stays tractable.
        reduced = []
        for part in parts:
            if not part.is_valid:
                part = part.buffer(0)
            part = part.simplify(15, preserve_topology=True)
            if not part.is_empty:
                reduced.append(part)
        if not reduced:
            continue
        union = unary_union(reduced)
        if not union.is_valid:
            union = union.buffer(0)
        merged[entry["id"]] = union
        # Containment stays finer than the overview drawing.
        unions[entry["id"]] = clean(union, display_tolerance(entry))
        containment_geoms[entry["id"]] = clean(union, 70)
        print(f"union {entry['id']} parts {len(reduced)}")

    to_wgs = Transformer.from_crs(2154, 4326, always_xy=True)
    display = []
    containment = []
    villages = [unions[e["id"]] for e in index["entries"] if e.get("drawn") and e["tier"] == 2 and e["id"] in unions]
    for entry in index["entries"]:
        geom = unions.get(entry["id"])
        contained = containment_geoms.get(entry["id"])
        if contained is not None:
            containment.append(feature(entry, "containment", contained, to_wgs))
        if geom is None:
            continue
        if entry.get("drawn") and entry["tier"] == 1:
            kids = [village for village in villages if village.intersects(geom)]
            exclusive = geom if not kids else geom.difference(unary_union(kids).buffer(TUCK_M))
            exclusive = drop_slivers(exclusive) if exclusive and not exclusive.is_empty else None
            if exclusive is not None:
                display.append(feature(entry, "exclusive", exclusive, to_wgs))
        elif not entry.get("drawn"):
            display.append(feature(entry, "hit", geom, to_wgs))
            # Bordeaux, Bordeaux Supérieur and Crémant share the same ground.
            # One outline is enough; the other two stay as invisible hit areas.
            if entry["id"] in ("bx-bordeaux-superieur", "bx-cremant-de-bordeaux"):
                continue
            limit = outer_limit(merged[entry["id"]])
            if not limit.is_empty:
                display.append(feature(entry, "outline", limit, to_wgs))

    def write(path: Path, features: list) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":")))
        print(f"wrote {path} features {len(features)} bytes {path.stat().st_size}")

    write(args.out, display)
    write(args.containment, containment)


if __name__ == "__main__":
    main()

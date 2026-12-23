# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyogrio==0.12.1", "pyproj==3.7.2"]
# ///
"""uv run scripts/convert_official_boundaries.py [--download]

Convert the official New Zealand GI and South African Wine of Origin boundaries into the site's GeoJSON.
LOCAL ONLY. Neither publisher grants an open licence to redistribute them, so the sources and the result
stay in .tmp/, which git ignores; there is deliberately no option to write elsewhere. When the owner has written
permission, copy the result over web/public/data, set each catalogue boundary and clear names_only.
"""
import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen

import pyogrio
import shapely as s
from pyproj import CRS
from shapely.geometry import mapping, shape

from build_origin_names import COLORS, NZ_REGIONS, TABLE, ZA_REGIONS, slug

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / ".tmp/official-source"
OUT = ROOT / ".tmp/official-boundaries"
IPONZ = "https://www.iponz.govt.nz/assets/GIRegister/"
# Register folder and file of each GI's "Geographical data" download.
NZ_FILES = {
    "northland": "1884/Northland-GI-boundary.zip", "auckland": "1872/Auckland-GI-boundary.zip", "matakana": "1881/Matakana-GI-boundary.zip",
    "kumeu": "1854/Kumeu-GI-boundary.zip", "waiheke-island": "1863/Waiheke-Island-GI-boundary.zip", "gisborne": "1842/Gisborne-GI-boundary.zip",
    "hawkes-bay": "1833/Hawkes-Bay-GI-boundary.zip", "central-hawkes-bay": "1878/Central-Hawkes-Bay-GI-boundary.zip",
    "wairarapa": "1851/Wairarapa-GI-boundary.zip", "gladstone": "1860/Gladstone-GI-boundary.zip",
    "martinborough": "1848/Martinborough-GI-boundary.zip", "nelson": "1836/Nelson-GI-boundary.zip",
    "marlborough": "1830/Marlborough-GI-boundary.zip", "canterbury": "1869/Canterbury-GI-boundary.zip",
    "north-canterbury": "1866/North-Canterbury-GI-boundary.zip", "waipara-valley": "1845/Waipara-Valley-GI-boundary.zip",
    "waitaki-valley-north-otago": "1875/Waitaki-Valley-North-Otago-GI-boundary.zip",
    "central-otago": "1839/Central-Otago-GI-boundary.zip", "bannockburn": "2926/Bannockburn-GI-boundary-v2.zip"}
WO = "https://services-eu1.arcgis.com/u4YTgbzxcollBKYL/arcgis/rest/services/WINE_OF_ORIGIN_SYSTEM_20260626/FeatureServer"
# Layer id: (level, name field, features in the 2026-06-26 edition).
WO_LAYERS = {1: ("Ward", "Ward", 102), 2: ("District", "District", 32), 3: ("Subregion", "REGION", 1), 4: ("Region", "Region", 6),
             5: ("Overarching region", "Region", 1), 6: ("Geographical unit", "PROVNAME", 6)}
TOLERANCE = 0.0005  # degrees, less for small wards


def fetch(url, path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=300) as response:
            path.write_bytes(response.read())
    return path


def wgs84(geometry, crs):
    """NZGD2000 and WGS 84 differ by less than the simplification, so its degrees are used as they are."""
    if crs is None or CRS.from_user_input(crs).to_epsg() not in (4326, 4167):
        raise ValueError(f"Unexpected coordinate system {crs}")
    west, south, east, north = geometry.bounds
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError(f"Not longitude and latitude: {geometry.bounds}")
    return geometry


def display(geometry, name):
    """A valid, simplified copy whose area stays within 2% of the source."""
    fixed = s.make_valid(geometry, method="structure")
    if abs(fixed.area - geometry.area) > fixed.area * 1e-3:
        raise ValueError(f"Repair changed {name}")
    result = s.set_precision(fixed.simplify(min(TOLERANCE, fixed.area ** 0.5 / 400)), 0.00001)
    result = s.multipolygons([p for p in s.get_parts(result) if p.geom_type == "Polygon"]) if result.geom_type != "Polygon" else result
    if not result.is_valid or result.is_empty or result.symmetric_difference(fixed).area > fixed.area * 0.02:
        raise ValueError(f"Simplification changed {name}")
    return s.orient_polygons(result)


def feature(id_, origin, name, kind, geometry):
    return dict(type="Feature", properties=dict(id=id_, origin_id=origin, name=name, label=name, kind=kind, color=COLORS.get(kind, COLORS["GI"]),
                                                bbox=[round(v, 5) for v in geometry.bounds]), geometry=mapping(geometry))


def new_zealand(table, raw):
    files = {}
    if {r["slug"] for r in table} != set(NZ_FILES):
        raise ValueError("The name table and the register files differ")
    for row in table:
        meta, _, geometry, _ = pyogrio.raw.read("/vsizip/" + str(raw / NZ_FILES[row["slug"]].split("/")[1]))
        area = wgs84(s.union_all(s.make_valid(s.from_wkb(geometry))), meta["crs"])
        id_ = "nz-" + row["slug"]
        files.setdefault(NZ_REGIONS.get(row["slug"], "new-zealand"), []).append(feature(id_, id_, row["name"], "GI", display(area, row["name"])))
    return files


def south_africa(table, raw):
    files, rows = {}, {(r["level"], r["name"].lower()): r for r in table}
    for layer, (level, field, count) in WO_LAYERS.items():
        data = json.loads((raw / f"wo-{layer}.geojson").read_text())
        if len(data["features"]) != count or data.get("exceededTransferLimit"):
            raise ValueError(f"{level}: expected {count}, got {len(data['features'])}")
        for f in data["features"]:
            row = rows[level, f["properties"][field].lower()]
            parent = row["within"][-1] if level == "Ward" and row["within"] else row["name"]
            origin = "za-" + slug(parent) + ("-ward" if level == "Ward" and not row["within"] else "")
            id_ = f"{origin}-{slug(row['name'])}" if level == "Ward" and row["within"] else origin
            region = ZA_REGIONS.get(parent, "south-africa") + ("-wards" if level == "Ward" and row["within"] else "")
            area = display(wgs84(s.make_valid(shape(f["geometry"]), method="structure"), "EPSG:4326"), row["name"])
            files.setdefault(region, []).append(feature(id_, origin, row["name"], level, area))
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="fetch missing sources into .tmp/official-source")
    args = parser.parse_args()
    if args.download:
        for path in NZ_FILES.values():
            fetch(IPONZ + path, RAW / path.split("/")[1])
        for layer in WO_LAYERS:
            fetch(f"{WO}/{layer}/query?where=1%3D1&outFields=*&outSR=4326&f=geojson", RAW / f"wo-{layer}.geojson")
    table = json.loads(TABLE.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name, features in {**new_zealand(table["NZ"], RAW), **south_africa(table["ZA"], RAW)}.items():
        path = OUT / f"{name}.geojson"
        path.write_text(json.dumps(dict(type="FeatureCollection", features=features), ensure_ascii=False, separators=(",", ":")) + "\n")
        total += len(features)
        print(name, len(features), path.stat().st_size)
    print("polygons", total)


if __name__ == "__main__":
    main()

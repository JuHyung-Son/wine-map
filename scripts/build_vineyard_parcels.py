# /// script
# requires-python = ">=3.11"
# dependencies = ["geopandas==1.1.1", "pyogrio==0.11.1", "shapely==2.1.2", "pyproj==3.7.2", "pandas==2.3.3", "numpy==2.3.4", "pmtiles==3.5.0", "mapbox-vector-tile==2.2.0"]
# ///
"""Build the vineyard parcel tiles (포도밭 필지) from three public datasets.

  uv run scripts/build_vineyard_parcels.py --download            # sources to .data/raw/vineyard-parcels
  uv run scripts/build_vineyard_parcels.py [tuscany portugal california]

Each dataset becomes .data/build/<name>-vineyard-parcels.pmtiles with one source layer, "parcels",
and a report of counts, CRS and validity in <raw>/<name>-report.json. Parcels carry no properties:
grower ids and other register fields of the sources stay out of the public tiles.

Needs tippecanoe 2.79.0 on PATH or in TIPPECANOE (`brew install tippecanoe`, or
`git clone -b 2.79.0 https://github.com/felt/tippecanoe && make`).
"""
import argparse
import csv
import gzip
import json
import math
import os
import random
import sqlite3
import subprocess
import tempfile
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path

import geopandas as gpd
import mapbox_vector_tile
import numpy as np
import pandas as pd
import pyproj
import shapely
from pmtiles.reader import MmapSource, Reader

ROOT = Path(__file__).resolve().parent.parent
LAYER = "parcels"
MINZOOM, MAXZOOM = 12, 14  # same zooms as the vineyard fields in internal/tiles/vineyards.go
MIN_AREA_M2 = 1  # digitising slivers

DATASETS = {
    "tuscany": {
        "epsg": 3003, "bounds": (9.6, 42.2, 12.4, 44.5), "area_epsg": 3035,
        "attribution": "Regione Toscana · ARTEA, Vigneti 2025 (CC BY)",
        "files": {"vigneti2025.zip": "https://dati.toscana.it/dataset/4775eb89-4a16-4687-9956-82e7b96604ab/resource/d8a8a37f-08d4-4748-b0da-6d75d6f80263/download/vigneti2025.zip"},
    },
    "portugal": {
        "epsg": 4326, "bounds": (-31.3, 32.3, -6.1, 42.2), "area_epsg": 3035,
        "attribution": "IFAP iSIP 2026 (CC BY 4.0)",
        "files": {
            "Culturas_2026.gpkg": "https://www.ifap.pt/isip/ows/resources/2026/Culturas_2026.gpkg",
            "BD_alfanumerica.zip": "https://www.ifap.pt/isip/ows/resources/2026/BD_alfanumerica.zip",
        },
    },
    "california": {
        "epsg": 4269, "bounds": (-124.5, 32.5, -114.1, 42.1), "area_epsg": 3310,
        "attribution": "California DWR Statewide Crop Mapping 2023 · Land IQ",
        "files": {"i15_crop_mapping_final_2023.zip": "https://data.cnra.ca.gov/dataset/6c3d65e3-35bb-49e1-a51e-49d5a2cf09a9/resource/25d0f174-4bec-4987-a402-602cd1372786/download/i15_crop_mapping_final_2023.zip"},
    },
}


def read_tuscany(raw: Path):
    d = gpd.read_file(f"zip://{raw / 'vigneti2025.zip'}")
    return d.geometry, d["comune"]


def read_california(raw: Path):
    # DWR class V is every vineyard: wine, table and raisin grapes are not told apart.
    # GDAL silently matches nothing when the filter field is not among the columns read.
    d = gpd.read_file(f"zip://{raw / 'i15_crop_mapping_final_2023.zip'}", where="MAIN_CROP = 'V'", columns=["COUNTY", "MAIN_CROP"])
    return d.geometry, d["COUNTY"]


def gpkg_wkb(blob: bytes) -> bytes:
    """WKB of a GeoPackage geometry: skips the header and its optional envelope."""
    assert blob[:2] == b"GP", "not a GeoPackage geometry"
    return blob[8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[blob[3] >> 1 & 7]:]


def read_portugal(raw: Path):
    # The GeoPackage has geometry and ids only; the crop code is in the CSV tables.
    district = {}
    with zipfile.ZipFile(raw / "BD_alfanumerica.zip") as z:
        for name in sorted(n for n in z.namelist() if n.startswith("BD_culturas/") and n.endswith(".csv")):
            with z.open(name) as f:
                for row in csv.DictReader((line.decode("utf-8-sig") for line in f), delimiter=";"):
                    if row["PUN_CUL_COD"] == "034":
                        assert row["PUN_CUL_DESC"] == "VINHA", row["PUN_CUL_DESC"]
                        district[int(row["CUL_ID"])] = Path(name).stem.split("_")[1]
    db = sqlite3.connect(f"file:{raw / 'Culturas_2026.gpkg'}?mode=ro", uri=True)
    (table, srs), = db.execute("select table_name, srs_id from gpkg_geometry_columns").fetchall()
    code, = db.execute("select organization_coordsys_id from gpkg_spatial_ref_sys where srs_id = ?", (srs,)).fetchone()
    shapes, places = [], []
    for cul_id, blob in db.execute(f'select cul_id, Shape from "{table}"'):
        if cul_id is not None and int(cul_id) in district:
            shapes.append(shapely.from_wkb(gpkg_wkb(blob)) if blob else None)
            places.append(district[int(cul_id)])
    print(f"portugal: {len(district)} VINHA rows in the CSV tables, {len(shapes)} with geometry")
    return gpd.GeoSeries(shapes, crs=code), pd.Series(places)


READERS = {"tuscany": read_tuscany, "portugal": read_portugal, "california": read_california}


def polygons(geometry: np.ndarray) -> np.ndarray:
    """Polygonal part of each geometry (make_valid can leave lines and points beside it)."""
    parts, index = shapely.get_parts(shapely.force_2d(geometry), return_index=True)
    # A GeometryCollection may hold multipolygons, so split twice.
    parts, inner = shapely.get_parts(parts, return_index=True)
    index = index[inner]
    keep = shapely.get_type_id(parts) == shapely.GeometryType.POLYGON
    out = np.full(len(geometry), None, dtype=object)
    for i, group in pd.Series(parts[keep]).groupby(index[keep]):
        out[i] = shapely.multipolygons(group.to_numpy()) if len(group) > 1 else group.iloc[0]
    return out


def clean(name: str, geometry: gpd.GeoSeries, places: pd.Series):
    spec = DATASETS[name]
    crs = pyproj.CRS(geometry.crs)
    assert crs.to_epsg() == spec["epsg"], f"{name}: source CRS is {crs.to_epsg()}, expected {spec['epsg']}"
    raw = geometry.to_numpy()
    empty = shapely.is_missing(raw) | shapely.is_empty(raw)
    invalid = ~empty & ~shapely.is_valid(raw)
    fixed = raw.copy()
    fixed[invalid] = shapely.make_valid(raw[invalid])
    operation = pyproj.transformer.TransformerGroup(crs, 4326, always_xy=True).transformers[0]
    wgs = gpd.GeoSeries(polygons(fixed), crs=crs).to_crs(4326)
    lonlat = wgs.to_numpy()
    rebroken = ~shapely.is_missing(lonlat) & ~shapely.is_valid(lonlat)  # reprojection can cross near-touching edges
    lonlat[rebroken] = polygons(shapely.make_valid(lonlat[rebroken]))
    area = gpd.GeoSeries(lonlat, crs=4326).to_crs(spec["area_epsg"]).area.fillna(0).to_numpy()
    sliver = area < MIN_AREA_M2
    duplicate = pd.Series(shapely.to_wkb(shapely.normalize(lonlat))).duplicated().to_numpy() & ~sliver
    keep = ~sliver & ~duplicate
    out, place, area = lonlat[keep], places[keep].reset_index(drop=True), area[keep]
    bounds = shapely.total_bounds(out)
    w, s, e, n = spec["bounds"]
    assert shapely.is_valid(out).all(), f"{name}: invalid geometry left"
    assert w <= bounds[0] and s <= bounds[1] and bounds[2] <= e and bounds[3] <= n, f"{name}: out of bounds {bounds}"
    report = {
        "source_crs": f"EPSG:{spec['epsg']}", "output_crs": "EPSG:4326", "transformation": f"{operation.description} ({operation.accuracy} m)",
        "raw": len(raw), "without_geometry": int(empty.sum()), "invalid_before": int(invalid.sum()),
        "invalid_after_reprojection_fixed": int(rebroken.sum()), "invalid_after": 0,
        "dropped_slivers": int((sliver & ~empty).sum()), "dropped_duplicates": int(duplicate.sum()), "parcels": len(out),
        "area_ha": round(float(area.sum()) / 1e4), "bounds": [round(float(v), 5) for v in bounds],
        "parcels_by_place": dict(Counter(place).most_common()),
    }
    return out, place, report


def build_tiles(name: str, geometry: np.ndarray, out: Path):
    tippecanoe = os.environ.get("TIPPECANOE", "tippecanoe")
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        source = Path(tmp) / "parcels.geojsonl"
        with source.open("w") as f:
            for g in shapely.to_geojson(shapely.set_precision(geometry, 1e-7, mode="pointwise")):
                f.write(f'{{"type":"Feature","properties":{{}},"geometry":{g}}}\n')
        built = Path(tmp) / out.name
        # Every parcel stays in every zoom: only its outline is simplified, and specks under a few
        # square tile units at z12-13 are merged (tippecanoe's tiny-polygon reduction).
        subprocess.run([
            tippecanoe, "-o", built, "-l", LAYER, "-n", f"{name} vineyard parcels", "-A", DATASETS[name]["attribution"],
            f"-Z{MINZOOM}", f"-z{MAXZOOM}", "-P", "--no-feature-limit", "--no-tile-size-limit", "--simplification=4",
            "--simplify-only-low-zooms", "--quiet", source,
        ], check=True)
        built.replace(out)


def verify_tiles(path: Path, geometry: np.ndarray, sample=1500) -> dict:
    """Reads the archive back: each sampled parcel must be drawn at its own place in the last zoom."""
    hits, sizes = 0, {}
    with path.open("rb") as f:
        reader = Reader(MmapSource(f))
        header = reader.header()
        assert (header["min_zoom"], header["max_zoom"]) == (MINZOOM, MAXZOOM), header
        picks = random.Random(1).sample(range(len(geometry)), min(sample, len(geometry)))
        for i in picks:
            p = geometry[i].representative_point()
            for z in range(MINZOOM, MAXZOOM + 1):
                n = 2 ** z
                fx = (p.x + 180) / 360 * n
                fy = (1 - math.asinh(math.tan(math.radians(p.y))) / math.pi) / 2 * n
                data = reader.get(z, int(fx), int(fy))
                assert data, f"no z{z} tile at {p}"
                sizes[z] = max(sizes.get(z, 0), len(data))
            tile = mapbox_vector_tile.decode(gzip.decompress(data), default_options={"y_coord_down": True})[LAYER]
            at = shapely.Point(fx % 1 * tile["extent"], fy % 1 * tile["extent"])
            hits += any(shapely.make_valid(shapely.geometry.shape(t["geometry"])).distance(at) <= 2 for t in tile["features"])
    assert hits >= 0.995 * len(picks), f"{path.name}: only {hits} of {len(picks)} sampled parcels found in the tiles"
    return {"file": path.name, "bytes": path.stat().st_size, "minzoom": MINZOOM, "maxzoom": MAXZOOM, "layer": LAYER,
            "tiles": header["addressed_tiles_count"], "sampled": len(picks), "sampled_found": hits,
            "largest_sampled_tile_bytes": sizes}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("datasets", nargs="*", help=f"default: {' '.join(DATASETS)}")
    parser.add_argument("--raw", type=Path, default=ROOT / ".data/raw/vineyard-parcels")
    parser.add_argument("--out", type=Path, default=ROOT / ".data/build")
    parser.add_argument("--download", action="store_true", help="only fetch missing source files (3.4 GB)")
    args = parser.parse_args()
    for name in args.datasets or DATASETS:
        raw = args.raw / name
        if args.download:
            raw.mkdir(parents=True, exist_ok=True)
            for file, url in DATASETS[name]["files"].items():
                if not (raw / file).exists():
                    print("download", url)
                    urllib.request.urlretrieve(url, raw / f"{file}.part")
                    (raw / f"{file}.part").rename(raw / file)
            continue
        geometry, places = READERS[name](raw)
        parcels, _, report = clean(name, geometry, places)
        args.out.mkdir(parents=True, exist_ok=True)
        out = args.out / f"{name}-vineyard-parcels.pmtiles"
        build_tiles(name, parcels, out)
        report["tiles"] = verify_tiles(out, parcels)
        (args.raw / f"{name}-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
        print(name, json.dumps({k: v for k, v in report.items() if k != "parcels_by_place"}, ensure_ascii=False))


if __name__ == "__main__":
    main()

# /// script
# requires-python = ">=3.12"
# dependencies = ["geopandas==1.1.1", "pyogrio==0.11.1", "shapely==2.1.2", "pyproj==3.7.2", "pandas==2.3.3", "numpy==2.3.4"]
# ///
"""Add ARTEA Vigneti 2025 plots to the Chianti named vineyards of the same name.

    uv run scripts/build_artea_named_vineyards.py <vigneti2025.zip>

Shapes are the register's own, only reprojected (EPSG:3003 -> 4326) and grouped per name. Running it again
replaces the same features. Afterwards rebuild the tiles: go run ./cmd/pipeline vineyards
"""
import hashlib
import json
import sys
from pathlib import Path

import geopandas as gpd
import pyproj
import shapely
from shapely.geometry import mapping, shape

SHA256 = "7d7c1413af52157f6c08f5a8da497c9097012bdf65390e733fa312d523800e3e"
SOURCE_URL = "https://dati.toscana.it/dataset/vigneti-regione-toscana"
ACCESSED = "2026-12-25"
GREVE, GAIOLE = "GREVE IN CHIANTI", "GAIOLE IN CHIANTI"
# catalog suffix: (municipality, registered name, objectids)
VINEYARDS = {
    "fontodi-vigna-del-sorbo": (GREVE, "Vigna del Sorbo (NTU)", [22800, 22837, 22875, 22876, 22877, 22878]),
    "fontodi-terrazze-san-leolino": (GREVE, "Vigna terrazze di San Leolino (T)", [22814, 22815, 22816, 22817, 22818, 22819]),
    "castello-di-meleto-vigna-casi": (GAIOLE, "Vigna Casi (T)", [32488, 32489, 32502, 32523]),
    "castello-di-meleto-vigna-trebbio": (GAIOLE, "Vigna il Trebbio (T)", [32494, 32495, 32524]),
    "castello-di-meleto-vigna-poggiarso": (GAIOLE, "Vigna Poggiarso (T)", [32496, 32497, 32510, 32515, 32517, 32528]),
    "castello-di-meleto-vigna-san-piero": (GAIOLE, "Vigna San Piero (T)", [32486, 32493, 32503, 32516]),
    "castello-di-meleto-vigna-parabuio": (GAIOLE, "Vigna Parabuio (T)", [32509]),
}
CATALOG = Path("content/us-vineyards.json")
GEOGRAPHY = Path("content/us-vineyard-geography.geojson")


def main(path: str) -> None:
    assert hashlib.sha256(Path(path).read_bytes()).hexdigest() == SHA256, "not the reviewed Vigneti2025 archive"
    near = pyproj.Transformer.from_crs(4326, 3003, always_xy=True).transform_bounds(11.2, 43.3, 11.6, 43.7)
    rows = gpd.read_file(f"zip://{path}", bbox=near)
    assert rows.crs.to_epsg() == 3003
    catalog = json.loads(CATALOG.read_text())
    entries = {e["id"]: e for e in catalog}
    built = []
    for suffix, (comune, name, ids) in VINEYARDS.items():
        # The listed rows have to be every row of that name in the municipality.
        plots = rows[(rows["comune"] == comune) & (rows["ToponimoMe"] == name)].sort_values("objectid")
        assert plots["objectid"].tolist() == sorted(ids), suffix
        assert plots.is_valid.all() and plots["DataFineVa"].str.startswith("9999").all(), suffix
        assert ((plots.area - plots["Sup_mq"]).abs() < 1.5).all(), suffix
        # Union only joins plots that share an edge; an overlap or a moved edge would change the area.
        joined = shapely.union_all(plots.geometry.to_numpy())
        assert abs(joined.area - plots.area.sum()) < 0.5, suffix
        # Coarser rounding makes one narrow edge of Vigna Casi cross itself.
        lonlat = shapely.set_precision(gpd.GeoSeries([joined], crs=3003).to_crs(4326).iloc[0], 1e-9)
        assert lonlat.is_valid and lonlat.geom_type in ("Polygon", "MultiPolygon"), suffix
        back = gpd.GeoSeries([lonlat], crs=4326).to_crs(3003).iloc[0]
        assert back.hausdorff_distance(joined) < 0.01 and abs(back.area - joined.area) < 1, suffix
        entry = entries[f"named-it-vineyard-{suffix}"]
        gid = f"register-it-vineyard-{suffix}"
        built.append((gid, {"type": "Feature", "properties": {
            "id": gid, "canonical_id": entry["id"], "name": entry["name"], "region": "chianti-classico",
            "source": "official", "source_url": SOURCE_URL, "accessed": ACCESSED, "source_snapshot": "Vigneti2025, updated 2026-02-26",
            "source_sha256": SHA256, "license": "CC BY", "attribution": "Regione Toscana · ARTEA, Vigneti 2025 (CC BY)",
            "location_method": "official-register", "approx": False, "meaning": "registered_plots_of_same_name", "not_ownership": True,
            "register_name": name, "register_municipality": comune, "register_objectids": sorted(ids),
            "register_area_m2": int(plots["Sup_mq"].sum()), "min_display_zoom": 13,
        }, "geometry": json.loads(json.dumps(mapping(lonlat)))}))
        entry["geometry_ids"] = [gid]
        entry.pop("note", None)  # it said the position was not verified; the panel explains register plots
        c = joined.centroid
        cx, cy = pyproj.Transformer.from_crs(3003, 4326, always_xy=True).transform(c.x, c.y)
        print(f"{gid}: {len(ids)} rows, {lonlat.geom_type} x{len(shapely.get_parts(lonlat))}, {joined.area:.1f} m2 (Sup_mq {plots['Sup_mq'].sum()}), {shapely.get_num_coordinates(lonlat)} pts, centre {cx:.5f},{cy:.5f}")
    shapes = [shape(f["geometry"]) for _, f in built]
    assert all(a.intersection(b).area == 0 for i, a in enumerate(shapes) for b in shapes[i + 1:]), "vineyards overlap"
    geography = json.loads(GEOGRAPHY.read_text())
    new = {gid for gid, _ in built}
    geography["features"] = [f for f in geography["features"] if f["properties"]["id"] not in new] + [f for _, f in built]
    GEOGRAPHY.write_text(json.dumps(geography, ensure_ascii=False, separators=(",", ":")) + "\n")
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")


main(sys.argv[1])

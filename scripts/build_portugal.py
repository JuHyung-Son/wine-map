# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2", "rasterio==1.4.3", "pillow==12.0.0"]
# ///
"""Build the Portuguese DOP, IGP and sub-region outlines for the map.

    uv run scripts/build_portugal.py [--cache DIR]

The law defines each area by distrito, municipio and freguesia, so an outline here is the union of
the freguesias the text names (docs/portugal-sources-2026-12-22.md). Freguesia polygons are DGT's
Carta Administrativa Oficial de Portugal, CAOP2025, from DGT's own downloads (CC BY 4.0).
It is a derived reference line: not surveyed, not planted land and not ownership.

Reads scripts/portugal_areas.json: one entry per area, with the source text it was transcribed from.
Fails when a named unit is missing or ambiguous or when a sub-region leaves its parent.
Azorean DOPs and the Portalegre sub-region also have a height limit, cut from Mapzen terrain tiles.
Writes web/public/data/<region>.geojson, <region>-subregions.geojson and, with --catalog, every bbox.
"""
import argparse
import hashlib
import json
import math
import re
import sqlite3
import unicodedata
import urllib.request
import zipfile
from pathlib import Path

from pyproj import Transformer
from shapely import make_valid, set_precision, wkb
from shapely.geometry import mapping, shape
from shapely.ops import transform, unary_union

ROOT = Path(__file__).resolve().parent.parent
AREAS = Path(__file__).with_name("portugal_areas.json")
OUT = ROOT / "web/public/data"
CAOP = "https://geo2.dgterritorio.gov.pt/caop/"
CAOP_PAGE = "https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"
# zip: (sha256, {geopackage: (layer, EPSG, freguesia count)})
FILES = {
    "CAOP_Continente_2025-gpkg.zip": ("87cd67f4b1fbadf23d9324e6fb231ff05531e4db347af36ccc7c6cbabe3ecd1d", {
        "Continente_CAOP2025.gpkg": ("cont_freguesias", 3763, 3049)}),
    "CAOP_RAM_2025-gpkg.zip": ("ae568ca2006e91205601309ff46bc8ae0cc73236165f095f8aa99a5b9a17e5d6", {
        "ArqMadeira_CAOP2025.gpkg": ("ram_freguesias", 5016, 54)}),
    "CAOP_RAA_2025-gpkg.zip": ("b0e3b4fe5544647eb4593e0222c6430fae7e50c97f953d8ceae10707c4df9dcf", {
        "ArqAcores_GOcidental_CAOP2025.gpkg": ("raa_oci_freguesias", 5014, 12),
        "ArqAcores_GCentral_GOriental_CAOP2025.gpkg": ("raa_cen_ori_freguesias", 5015, 144)}),
}
SIMPLIFY_M = 40
DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
DEM_ZOOM = 12
MIN_PART_M2 = 20_000  # rocks and slivers no reader can see at z13
PREFIX = re.compile(r"^(uniao das freguesias|uniao de freguesias|freguesia) (de |do |da |dos |das )?")


def key(name):
    """Case, accent, hyphen and punctuation-free form of a place name."""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def members(name):
    """Former freguesias joined in a unit's name, each as its possible spellings.

    'União das freguesias de Carlão e Amieiro' -> {carlao}, {amieiro}
    'Lamego (Almacave e Sé)' -> {almacave, lamego almacave}, {se, lamego se}
    """
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    text = PREFIX.sub("", text)
    found = []
    group = re.match(r"^(.*?)\(([^)]*)\)(.*)$", text)
    if group:
        head, inner, text = group.groups()
        before = re.split(r",| e ", head)
        found += [{key(p)} for p in before[:-1]]
        inside = [PREFIX.sub("", p) for p in re.split(r",| e ", inner)]
        found += [{key(p), key(f"{before[-1]} {p}")} for p in inside]
        if len(inside) == 1:  # 'Sesimbra (Castelo)' answers to either name
            found[-1].add(key(before[-1]))
    found += [{key(p)} for p in re.split(r",| e ", text)]
    return [m for m in found if m != {""}]


def fetch(name, cache):
    file = cache / name
    if not file.exists():
        with urllib.request.urlopen(CAOP + name, timeout=300) as response:
            data = response.read()
        file.write_bytes(data)
    got = hashlib.sha256(file.read_bytes()).hexdigest()
    if got != FILES[name][0]:
        raise SystemExit(f"{name}: sha256 {got} is not the reviewed file")
    return zipfile.ZipFile(file)


def geometry(blob):
    """A GeoPackage geometry: an 8-byte header and an optional envelope, then WKB."""
    if blob[:2] != b"GP":
        raise SystemExit("not a GeoPackage geometry")
    return wkb.loads(blob[8 + (0, 32, 48, 48, 64)[blob[3] >> 1 & 7]:])


def load_units(cache, former=()):
    """Every freguesia: code, name, concelho, distrito or island, and geometry in metres.

    former gives the parishes merged into a unit whose present name no longer lists them.
    """
    units = []
    for name, (_, packages) in FILES.items():
        with fetch(name, cache) as archive:
            for package, (layer, epsg, count) in packages.items():
                db = sqlite3.connect(":memory:")
                db.deserialize(archive.read(package))
                srs = db.execute("SELECT srs_id FROM gpkg_contents WHERE table_name = ?", (layer,)).fetchone()
                rows = db.execute(f"SELECT dtmnfr, freguesia, municipio, distrito_ilha, geom FROM {layer}").fetchall()
                db.close()
                if srs != (epsg,) or len(rows) != count:
                    raise SystemExit(f"{package}: unexpected CRS {srs} or {len(rows)} freguesias")
                units += [{"code": code, "name": freguesia.strip(), "concelho": concelho,
                           "group": re.sub(r"^ilha (de |do |da |das |dos )?", "", key(group)), "epsg": epsg,
                           "geom": make_valid(geometry(blob)), "members": members(freguesia)}
                          for code, freguesia, concelho, group, blob in rows]
    if len({u["code"] for u in units}) != len(units):
        raise SystemExit("duplicate freguesia codes")
    for row in former:
        hits = [u for u in units if (key(u["concelho"]), key(u["name"])) == (key(row["concelho"]), key(row["freguesia"]))]
        if len(hits) != 1:
            raise SystemExit(f"former freguesias: no single {row['concelho']}/{row['freguesia']}")
        hits[0]["members"], hits[0]["renamed"] = [{key(p) for p in m} for m in row["members"]], True
    return units


def concelho_units(units, concelho, group=None):
    """A concelho's freguesias. Lagoa and Calheta each name two concelhos, so those need their distrito or island."""
    rows = [u for u in units if key(u["concelho"]) == key(concelho) and group in (None, u["group"])]
    if len({u["group"] for u in rows}) != 1:
        raise SystemExit(f"concelho {concelho} matches {sorted({u['group'] for u in rows})}")
    return rows


def find_freguesia(units, concelho, name):
    """(unit, member index). The index is None for a whole unit, else the merged parish the law names."""
    rows = concelho_units(units, concelho)
    wanted = key(name)
    exact = [u for u in rows if not u.get("renamed") and wanted in (key(u["name"]), PREFIX.sub("", key(u["name"])))]
    if len(exact) == 1:
        return exact[0], None
    hits = [(u, i) for u in rows for i, m in enumerate(u["members"]) if wanted in m]
    if len(hits) != 1:
        raise SystemExit(f"{concelho}: {name!r} matches {[u['name'] for u, _ in hits]}; has {[u['name'] for u in rows]}")
    return hits[0]


def resolve(units, rules):
    """The freguesias a definition names, and the codes of those it covers only in part.

    A trailing * marks a freguesia the law takes in part. There is no public line for the part, so the
    whole unit is drawn (or, in except_freguesias, kept) and the area is flagged approximate.
    """
    chosen, partial, named = {}, set(), {}
    for rule in rules:
        if "distrito" in rule or "ilha" in rule:
            group = key(rule.get("distrito") or rule["ilha"])
            rows = [u for u in units if u["group"] == group]
        else:
            rows = concelho_units(units, rule["concelho"], key(rule["in"]) if "in" in rule else None)
        if not rows:
            raise SystemExit(f"nothing matches {rule}")
        if "freguesias" in rule:
            rows = []
            for name in rule["freguesias"]:
                unit, member = find_freguesia(units, rule["concelho"], name.rstrip("*"))
                rows.append(unit)
                if name.endswith("*"):
                    partial.add(unit["code"])
                if member is not None:
                    named.setdefault(unit["code"], (unit, set()))[1].add(member)
        for skip in rule.get("except_concelhos", []):
            left = [u for u in rows if key(u["concelho"]) != key(skip)]
            if len(left) == len(rows):
                raise SystemExit(f"{skip} is not in {rule}")
            rows = left
        gone = {}
        for skip in rule.get("except_freguesias", []):
            concelho, name = skip.split("/") if "/" in skip else (rule["concelho"], skip)
            unit, member = find_freguesia(units, concelho, name)
            gone.setdefault(unit["code"], (unit, set()))[1].add(member)
        for code, (unit, taken) in gone.items():
            if None in taken or len(taken) == len(unit["members"]):
                rows = [u for u in rows if u["code"] != code]
            else:
                partial.add(code)  # only some of the merged parishes leave, so the unit stays
        chosen.update({u["code"]: u for u in rows})
    partial |= {code for code, (unit, taken) in named.items() if len(taken) < len(unit["members"])}
    return list(chosen.values()), partial & set(chosen)


def below(limit, bounds, cache):
    """Ground at or below limit metres, from Mapzen terrarium tiles at z12 (about 30 m here), in EPSG:3857."""
    import numpy as np
    import rasterio.features
    from PIL import Image
    from rasterio.transform import from_origin

    n, half = 1 << DEM_ZOOM, math.pi * 6378137
    size = 2 * half / n
    x0, x1 = int((bounds[0] + half) // size), int((bounds[2] + half) // size)
    y0, y1 = int((half - bounds[3]) // size), int((half - bounds[1]) // size)
    height = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            file = cache / f"terrarium-{DEM_ZOOM}-{x}-{y}.png"
            if not file.exists():
                with urllib.request.urlopen(f"{DEM}/{DEM_ZOOM}/{x}/{y}.png", timeout=60) as response:
                    file.write_bytes(response.read())
            rgb = np.asarray(Image.open(file).convert("RGB"), dtype=float)
            if rgb.shape != (256, 256, 3):
                raise SystemExit(f"{file.name}: unexpected tile")
            height[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = (
                rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768)
    mask = height <= limit
    grid = from_origin(x0 * size - half, half - y0 * size, size / 256, size / 256)
    return unary_union([shape(g) for g, _ in rasterio.features.shapes(mask.astype("uint8"), mask=mask, transform=grid)])


def outline(chosen, cache, max_altitude=None, main_islands=False):
    """(lon/lat union, km2). Merged in metres and thinned; each island group keeps its own UTM zone."""
    done, area = [], 0
    for epsg in sorted({u["epsg"] for u in chosen}):
        rows = [u for u in chosen if u["epsg"] == epsg]
        merged = make_valid(unary_union([u["geom"] for u in rows]).simplify(5).buffer(1).buffer(-1))
        if main_islands:  # freguesias of Funchal and Santa Cruz also hold the Selvagens and Desertas
            mains = []
            for group in {u["group"] for u in rows}:
                mains.append(max(polygons(unary_union([u["geom"] for u in rows if u["group"] == group])), key=lambda g: g.area))
            merged = unary_union([p for p in polygons(merged) if min(p.distance(m) for m in mains) < 2000])
        if max_altitude is not None:
            there = Transformer.from_crs(epsg, 3857, always_xy=True).transform
            back = Transformer.from_crs(3857, epsg, always_xy=True).transform
            low = transform(back, below(max_altitude, transform(there, merged).bounds, cache))
            merged = merged.intersection(make_valid(low)).buffer(30).buffer(-60).buffer(30)
        merged = make_valid(merged.simplify(SIMPLIFY_M, preserve_topology=True))
        kept = [p for p in polygons(merged) if p.area >= MIN_PART_M2]
        area += sum(p.area for p in kept)
        done += [transform(Transformer.from_crs(epsg, 4326, always_xy=True).transform, p) for p in kept]
    geom = set_precision(unary_union(done), 1e-5)
    if geom.is_empty or not geom.is_valid:
        raise SystemExit("invalid outline")
    return geom, area / 1e6


def polygons(geom):
    if geom.geom_type == "Polygon":
        return [geom]
    return [p for g in getattr(geom, "geoms", []) for p in polygons(g)]


def label_point(geom):
    """Inside the largest part, so an archipelago's name sits on an island."""
    return max(getattr(geom, "geoms", [geom]), key=lambda g: g.area).representative_point()


def rounded(geom):
    def walk(c):
        return [walk(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 5), round(c[1], 5)]
    g = mapping(geom)
    return {"type": g["type"], "coordinates": walk(g["coordinates"])}


def build(units, areas, cache):
    """GeoJSON features per output file and a catalog row per area."""
    files, rows, drawn = {}, {}, {}
    for a in areas["areas"]:
        parent = a.get("origin_id")
        if a.get("same_area_as"):
            chosen, partial, geom, km2 = drawn[a["same_area_as"]]
        else:
            chosen, partial = resolve(units, a["rules"])
            geom, km2 = outline(chosen, cache, a.get("max_altitude"), a.get("main_islands", False))
        drawn[a["id"]] = (chosen, partial, geom, km2)
        if parent and (outside := {u["code"] for u in chosen} - {u["code"] for u in drawn[parent][0]}):
            raise SystemExit(f"{a['id']} has {sorted(outside)} outside {parent}")
        approx = bool(partial or a.get("omitted") or a.get("max_altitude"))
        props = {"id": a["id"], "origin_id": parent or a["id"], "kind": a["kind"], "name": a["name"], "color": a["color"],
                 "approx": approx, "source_url": a["source_url"], "source_type": "official", "license": "CC BY 4.0"}
        label = props
        if not parent:
            overlap = a["kind"] == "IGP" or a.get("same_area_as")  # its line is drawn, its fill would hide the DOPs
            props = {**props, "D_DO": a["name"], "label": "", **({"fill_opacity": 0} if overlap else {})}
            label = {**props, "label": a.get("label", f"{a['name']} IGP" if a["kind"] == "IGP" else a["name"])}
        name = f"{a['region']}-subregions" if parent else a["region"]
        shapes, labels = files.setdefault(name, ([], []))
        shapes.append({"type": "Feature", "properties": props, "geometry": rounded(geom)})
        if label.get("label") != "":
            labels.append({"type": "Feature", "properties": label, "geometry": rounded(label_point(geom))})
        rows[a["id"]] = {"bbox": [round(v, 6) for v in geom.bounds], "approx": approx, "km2": round(km2, 1),
                         "freguesias": len(chosen),
                         "partial": sorted(f"{u['concelho'].title()}/{u['name']}" for u in chosen if u["code"] in partial)}
    # A click takes the shape drawn last and a crowded label the one read first, so filled DOPs beat outlines in both.
    outlined = lambda f: f["properties"].get("fill_opacity") == 0
    return {name: sorted(reversed(shapes), key=outlined, reverse=True) + sorted(labels, key=outlined)
            for name, (shapes, labels) in files.items()}, rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", type=Path, default=ROOT / ".data/raw/portugal")
    ap.add_argument("--catalog", type=Path, help="write bbox, size and partial units of every area here")
    args = ap.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    areas = json.loads(AREAS.read_text())
    files, rows = build(load_units(args.cache, areas["former"]), areas, args.cache)
    for name, features in files.items():
        text = json.dumps({
            "type": "FeatureCollection",
            "attribution": "Fonte: Direção-Geral do Território (DGT) · CAOP2025 · CC BY 4.0",
            "source": CAOP_PAGE, "license": "https://creativecommons.org/licenses/by/4.0/",
            "modifications": f"Freguesias named in each specification merged; simplified at {SIMPLIFY_M} m; EPSG:4326",
            "features": features}, ensure_ascii=False, separators=(",", ":"))
        (OUT / f"{name}.geojson").write_text(text + "\n")
        print(f"{name}: {sum(f["geometry"]["type"] != "Point" for f in features)} areas, {len(text) // 1024} KB")
    for i, r in rows.items():
        print(f"{i:32} {r['km2']:>6} km2 {r['freguesias']:>5} freguesias {'~' if r['approx'] else ' '} {'; '.join(r['partial'])}")
    if args.catalog:
        args.catalog.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n")


if __name__ == "__main__":
    main()

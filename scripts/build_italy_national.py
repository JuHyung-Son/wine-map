# /// script
# requires-python = ">=3.12"
# dependencies = ["pyshp==3.0.3", "pyproj==3.7.2", "pypdf==6.1.1", "shapely==2.1.2"]
# ///
"""Italian DOCG/DOC/IGT production zones: regional GIS first, EU_PDO.gpkg municipal outlines second.

uv run scripts/build_italy_national.py --download   # fetch into .data/raw/italy-national, then build
uv run scripts/build_italy_national.py              # rebuild from the files already there
uv run scripts/build_italy_national.py --only-vigna [--download]   # alto-adige-vigna.geojson and vigna.json alone

Writes the GeoJSON files, and origins.json (entries to put in content/origins.json, replacing the same ids)
and report.json into --handoff. It never edits content/origins.json itself.

EU_PDO.gpkg (Candiago et al. 2022, CC BY 4.0) holds PDOs only, as whole municipalities, frozen at
4 November 2021. It is the approximate fallback and has no IGT. The regional layers are the
delimited zones. A regional outline replaces the fallback only when the regions that supplied it
cover the whole appellation, so a cross-border zone is never cut at a regional border.
Barolo, Barbaresco, Chianti Classico and Etna keep their existing files.
"""
import argparse
import hashlib
import io
import json
import re
import sqlite3
import struct
import unicodedata
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

import shapefile
import shapely as s
from pyproj import CRS, Transformer
from shapely import wkb
from shapely.geometry import mapping, shape
from shapely.ops import transform

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / ".data/raw/italy-national"
HANDOFF = ROOT / ".tmp/italy"
OUT = ROOT / "web/public/data"
CATALOG = ROOT / "content/origins.json"
ACCESSED = "2026-12-23"
CC_BY = "CC-BY-4.0"
BOUNDS = (6.5, 35.3, 18.7, 47.2)

VENETO = "https://idt2-geoserver.regione.veneto.it/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=rv:{}&outputFormat=application/json&srsName=EPSG:4326"
LAZIO = "https://geoportale.regione.lazio.it/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=geonode:Vini_{}_Regione_Lazio&outputFormat=application/json&srsName=EPSG:4326"
BOLZANO = "https://geoservices6.civis.bz.it/geoserver/p_bz-Agriculture/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=p_bz-Agriculture:{}&outputFormat=application/json&srsName=EPSG:4326"
FILES = {
    "EU_PDO.gpkg": "https://ndownloader.figshare.com/files/35955185",
    "eambrosia.json": "https://webgate.ec.europa.eu/eambrosia-api/api/v1/geographical-indications",
    "elenco-dop.pdf": "https://www.masaf.gov.it/flex/files/e/a/c/D.3b34b403c9bb8667ee4b/Elenco_alfabetico_Vini_DOP_italiani.pdf",
    "toscana.zip": "https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip",
    "piemonte.zip": "https://www.datigeo-piem-download.it/direct/Geoportale/RegionePiemonte/AGRICOLTURA/Aree_vini_DOC_DOCG/aree_produzione_vini.zip",
    "veneto-DOC.json": VENETO.format("c1016231_doc"),
    "veneto-DOCG.json": VENETO.format("c1016271_docg"),
    "veneto-IGT.json": VENETO.format("c1016261_igt"),
    "lazio-DOC.json": LAZIO.format("DOC"),
    "lazio-DOCG.json": LAZIO.format("DOCG"),
    "lazio-IGT.json": LAZIO.format("IGT"),
    "bolzano-zones.json": BOLZANO.format("DOCAndIGTZones"),
    "bolzano-uga.json": BOLZANO.format("AdditionalGeographicalLocations"),
    # In EPSG:4326 the service rounds to 4 decimals (about 10 m), which breaks 36 of these small shapes. In metres it does not.
    "bolzano-vigna.json": BOLZANO.format("VineyardMentions").replace("EPSG:4326", "EPSG:25832"),
}
EU_SOURCE = dict(name="Candiago et al. (2022) · Wine PDO map (EU_PDO.gpkg)",
                 url="https://doi.org/10.6084/m9.figshare.c.5877659.v1", type="secondary", accessed=ACCESSED)
EU_NOTE = "EU 규정 문서(2021-11-04 기준)를 지자체 단위로 옮긴 참고 경계입니다. 실제 생산 구역보다 넓을 수 있습니다."
# `licensed` is set only where the licence of this very dataset was read. The rest are refused by build().
REGIONS = {
    "Toscana": dict(licensed=True, license=CC_BY, name="Regione Toscana · Zone di produzione vini", url=FILES["toscana.zip"]),
    "Piemonte": dict(licensed=True, license=CC_BY, name="Regione Piemonte · Aree di produzione vini DOC/DOCG",
                     url="https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67"),
    "Veneto": dict(licensed=False, license="IODL-2.0", name="Regione del Veneto · Zone DOC/DOCG/IGT",
                   url="https://www.regione.veneto.it/web/ambiente-e-territorio/geoportale"),
    "Lazio": dict(licensed=False, license=CC_BY, name="Regione Lazio · ARSIAL · Vini DOC/DOCG/IGT",
                  url="https://geoportale.regione.lazio.it/about/"),
    "Alto Adige": dict(licensed=True, license="CC0-1.0", name="Provincia autonoma di Bolzano · DOC and IGT zones",
                       url="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:DOCAndIGTZones"),
}
UGA_SOURCE = dict(name="Provincia autonoma di Bolzano · Additional geographical units (UGA)", type="official", accessed=ACCESSED,
                  url="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:AdditionalGeographicalLocations")
VIGNA_SOURCE = dict(name="Provincia autonoma di Bolzano · Vigna mentions", type="official", accessed=ACCESSED,
                    url="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:VineyardMentions")
VIGNA_FILE = "alto-adige-vigna.geojson"
EXISTING = {"barolo", "barbaresco", "chianti classico", "etna"}
# Names whose production rules place them wholly in the region that publishes the layer. EU_PDO.gpkg has no PGI and no
# PDO after 2021 to check an extent against, so any other such name waits for the same evidence (docs/italy-sources-*.md).
WHOLE = {"toscana", "colli toscana centrale", "alta valle greve", "montecastelli", "val magra", "mitterberg", "canelli"}
# Friuli and delle Venezie were registered after the MASAF list was made (rules cited in docs/italy-sources-*.md).
# Bosco Eliceo, Colli Lanuvini and Est! Est!! Est!!! stand in its DOC section (nos. 74-405) with the term mistyped.
MORE_TERMS = {"2176": "DOC", "2360": "DOC", "287": "DOC", "704": "DOC", "705": "DOC"}
# Spellings in the regional layers that differ from the register.
ALIASES = {"Cisterna": "Cisterna d'Asti", "ROSSO DELLA VALDICORNIA": "Rosso della Val di Cornia"}
# Hand-written entries in content/origins.json that only gain an outline.
KEEP_TEXT = {"toscana": "Toscana", "colli-della-toscana-centrale": "Colli della Toscana Centrale",
             "alta-valle-della-greve": "Alta Valle della Greve"}
# Region pages. Everything else goes to the national layer.
NAMED = {
    "montalcino": ["Brunello di Montalcino", "Rosso di Montalcino", "Moscadello di Montalcino", "Sant'Antimo"],
    "bolgheri": ["Bolgheri", "Bolgheri Sassicaia", "Terratico di Bibbona", "Val di Cornia",
                 "Val di Cornia Rosso", "Suvereto"],
    "alto-adige": ["Alto Adige", "Lago di Caldaro", "Mitterberg"],
    "valpolicella": ["Valpolicella", "Valpolicella Ripasso", "Amarone della Valpolicella", "Recioto della Valpolicella"],
}
NATIONAL = "italy-wine"
# Category keys already mapped to the palette in web/src/map/cartography.ts SOURCE_COLORS.
SCHEMES = {"DOCG": "PDO", "DOC": "PDO", "IGT": "PGI"}
COLORS = {"DOCG": "#ec94ac", "DOC": "#e8ad66", "IGT": "#60a6b4"}
# Regional and IGT outlines cover whole regions: line only, or their fills bury the local zones.
FILL_MAX_KM2 = 2500
# Simplification in metres. The national file is loaded whole, so it is coarser than the four region files, most of all
# where the outline is whole municipalities anyway. 60/60 gave 4.5 MB (1.1 MB gzipped), 60/200 gives 3.1 MB (0.8 MB).
TOLERANCE, NATIONAL_OFFICIAL, NATIONAL_APPROX = 10, 60, 200
TO_METRES = Transformer.from_crs(4326, 3035, always_xy=True).transform
TO_DEGREES = Transformer.from_crs(3035, 4326, always_xy=True).transform
FROM_UTM32 = Transformer.from_crs(25832, 4326, always_xy=True).transform
CONNECTORS = {"della", "dello", "delle", "degli", "dei", "del", "di", "da", "d", "in", "e", "la", "il", "lo", "l"}


def fold(text):
    return re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()).strip()


def key(name):
    """Matches 'AMARONE VALPOLICELLA' to 'Amarone della Valpolicella'."""
    return " ".join(w for w in fold(name).split() if w not in CONNECTORS)


def names(protected):
    """The register writes alternatives as one string: 'Alto Adige / dell'Alto Adige / Südtirol'."""
    return [n.strip() for part in protected for n in re.split(r"\s*/\s*|\s+o\s+", part, flags=re.I) if n.strip()]


def slug(name):
    return fold(name).replace(" ", "-")


def file_tail(number):
    """PDO-IT-A1896 and PDO-IT-01896 are the same registration."""
    m = re.fullmatch(r"P[DG][OI]-IT-[A-Z]?(\d+)(?:-AM\d+)?", number or "")
    return m[1].lstrip("0") if m else None


def read_terms(text):
    """DOC/DOCG by file number, from the MASAF list of Italian PDO wines."""
    terms = {}
    for term, number in re.findall(r"\b(DOCG|DOC)\b\s+(PDO-IT-[A-Z]?\d+)", text):
        if terms.setdefault(file_tail(number), term) != term:
            raise ValueError(f"MASAF list gives two terms for {number}")
    return terms


def read_register(rows):
    """Registered Italian wine names, PDO and PGI, from eAmbrosia."""
    register = []
    for r in rows:
        if r.get("productType") != "WINE" or "IT" not in (r.get("countries") or []) or r.get("status") != "registered":
            continue
        if r["giType"] not in ("PDO", "PGI") or not r.get("protectedNames"):
            raise ValueError(f"Unexpected eAmbrosia record {r.get('giIdentifier')}")
        # Several IGTs carry no file number; the register identifier is always present.
        register.append(dict(names=names(r["protectedNames"]), scheme=r["giType"],
                             number=r.get("fileNumber") or "", gi=r["giIdentifier"]))
    return register


def gpkg_geometry(blob):
    """GeoPackage binary: 'GP', version, flags, srs id, optional envelope, WKB."""
    if blob[:2] != b"GP":
        raise ValueError("Not a GeoPackage geometry")
    flags = blob[3]
    envelope = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[flags >> 1 & 7]
    srs = struct.unpack(("<" if flags & 1 else ">") + "i", blob[4:8])[0]
    return srs, wkb.loads(blob[8 + envelope:])


def read_eu(path):
    """PDO outlines by file number, in degrees."""
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    table, column = db.execute("SELECT table_name, column_name FROM gpkg_geometry_columns").fetchone()
    codes = dict(db.execute("SELECT srs_id, organization_coordsys_id FROM gpkg_spatial_ref_sys"))
    zones = {}
    for number, blob in db.execute(f'SELECT PDOid, "{column}" FROM "{table}" WHERE PDOid LIKE \'PDO-IT-%\''):
        srs, geometry = gpkg_geometry(blob)
        if codes[srs] != 3035:
            raise ValueError(f"Expected EPSG:3035, got {codes[srs]}")
        zones.setdefault(file_tail(number), []).append(geometry)
    return {n: clean(transform(TO_DEGREES, s.union_all([s.make_valid(g) for g in parts]))) for n, parts in zones.items()}


def clean(geometry):
    """Polygons only, valid and inside Italy."""
    geometry = s.make_valid(geometry)
    parts = [p for p in s.get_parts(geometry).tolist() if p.geom_type in ("Polygon", "MultiPolygon")]
    result = s.union_all(parts)
    if result.is_empty or not result.is_valid:
        raise ValueError("Empty or invalid polygon")
    w, south, e, n = result.bounds
    if not (BOUNDS[0] < w and BOUNDS[1] < south and e < BOUNDS[2] and n < BOUNDS[3]):
        raise ValueError(f"Outside Italy: {result.bounds}")
    return result


def shp_rows(path, stem):
    """Rows of one shapefile in a ZIP, reprojected from its own .prj."""
    with zipfile.ZipFile(path) as archive:
        base = [n[:-4] for n in archive.namelist() if re.search(stem + r"\.shp$", n)]
        if len(base) != 1:
            raise ValueError(f"{path.name}: expected one {stem}, found {base}")
        crs = CRS.from_wkt(archive.read(base[0] + ".prj").decode())
        project = Transformer.from_crs(crs, 4326, always_xy=True).transform
        reader = shapefile.Reader(**{x: io.BytesIO(archive.read(f"{base[0]}.{x}")) for x in ("shp", "shx", "dbf")},
                                  encoding="utf-8", encodingErrors="strict")
        for row in reader.iterShapeRecords():
            yield row.record.as_dict(), clean(transform(project, s.make_valid(shape(row.shape.__geo_interface__))))


def json_rows(path):
    data = json.loads(path.read_text())
    rows = data.get("features") or []
    if not rows or data.get("numberMatched", len(rows)) != len(rows):
        raise ValueError(f"{path.name}: incomplete response, {len(rows)} features")
    crs = (data.get("crs") or {}).get("properties", {}).get("name", "EPSG:4326")
    if not re.search(r"4326$|CRS84$|25832$", crs):
        raise ValueError(f"{path.name}: unexpected {crs}")
    for row in rows:
        if row["geometry"]:
            geometry = shape(row["geometry"])
            yield row["properties"], clean(transform(FROM_UTM32, s.make_valid(geometry)) if crs.endswith("25832") else geometry)


def field(properties, name):
    if not properties.get(name):
        raise ValueError(f"Missing {name}; the layer has {sorted(properties)}")
    return str(properties[name]).strip()


def read_regions(raw, enabled):
    """{(name key, scheme): {region: geometry}} and the DOC/DOCG term a layer gives. Both terms are PDO."""
    zones, terms = {}, {}

    def add(region, name, scheme, geometry, term=None):
        for alias in names([ALIASES.get(name, name)]):
            zones.setdefault((key(alias), scheme), {}).setdefault(region, []).append(geometry)
            if term:
                terms[key(alias)] = term

    if "Toscana" in enabled:
        for p, g in shp_rows(raw / "toscana.zip", r"zo_vin_nom_zon_\d{4}_\d{2}"):
            term = field(p, "CLA_ZON")
            add("Toscana", field(p, "NOM_ZON"), SCHEMES[term], g, term)
    if "Piemonte" in enabled:
        for p, g in shp_rows(raw / "piemonte.zip", "aree_produzione_vini"):
            term = field(p, "tipo")
            add("Piemonte", field(p, "denominazi"), SCHEMES[term], g, term)
    if "Alto Adige" in enabled:
        # Rows without geometry are bookkeeping entries (table wine, zones of other provinces).
        for p, g in json_rows(raw / "bolzano-zones.json"):
            add("Alto Adige", field(p, "NAME_IT"), "PGI" if field(p, "MIPAF").startswith("C") else "PDO", g)
    for region in ("Veneto", "Lazio"):
        for term in ("DOC", "DOCG", "IGT") if region in enabled else ():
            for p, g in json_rows(raw / f"{region.lower()}-{term}.json"):
                add(region, field(p, "denominazi"), SCHEMES[term], g, term)
    return {k: {r: s.union_all(g) for r, g in v.items()} for k, v in zones.items()}, terms


def title(text):
    """'COLLI SENESI' to 'Colli Senesi', 'TERRE DI VINCI' to 'Terre di Vinci'."""
    words = re.sub(r"[^\W\d_]+", lambda m: m[0].capitalize(), text)
    return re.sub(r"(?<=\s)(Di|Del|Della|Dei|Degli|Delle)(?=\s)", lambda m: m[0].lower(), words)


def read_subzones(raw, enabled):
    """[(name, appellation, region, geometry)] for the sottozone the regional layers hold as their own shapes."""
    rows = []
    if "Toscana" in enabled:
        for p, g in shp_rows(raw / "toscana.zip", r"sz_vin_\d{4}_\d{2}"):
            parent = field(p, "NOM_ZON")
            rows.append((title(field(p, "NOM_SZO").removeprefix(parent + " ")), parent, "Toscana", g))
    if "Piemonte" in enabled:
        # 'Barbera d'Asti Superiore "Nizza"' is left out: Nizza has been a DOCG of its own since.
        for p, g in shp_rows(raw / "piemonte.zip", "aree_produzione_vini"):
            if m := re.fullmatch(r"Barbera D'Asti superiore (Tinella|Colli Astiani)", field(p, "denominazi")):
                rows.append((m[1], "Barbera d'Asti", "Piemonte", g))
    return rows


# The layer writes umlauts as OE/UE. Spellings follow the consortium's list (docs/italy-sources-*.md).
UGA_SPELLING = {"KUECHELBERG": "Küchelberg", "PRAZOELL": "Prazöll", "SOELL": "Söll", "TRAMIN-SOELL": "Tramin-Söll",
                "EPPAN BERG": "Eppan-Berg"}


def read_uga(raw):
    """[(name, geometry)]. Four Tramin units are listed twice, once with the village name, over one shape."""
    rows = [(UGA_SPELLING.get(field(p, "NAME_DE")) or title(field(p, "NAME_DE")), g) for p, g in json_rows(raw / "bolzano-uga.json")]
    by_name = dict(rows)
    if len(by_name) != len(rows):
        raise ValueError("Repeated UGA name")
    for name in [n for n in by_name if n.startswith("Tramin-")]:
        short = name.removeprefix("Tramin-")
        if by_name[short].symmetric_difference(by_name[name]).area > by_name[name].area * 0.001:
            raise ValueError(f"{short} and {name} differ")
        by_name[f"{short} / {name}"] = by_name.pop(name)
        del by_name[short]
    if len(by_name) != 86:
        raise ValueError(f"Expected 86 UGA, got {len(by_name)}")
    return list(by_name.items())


def read_vigna(raw):
    """[(name, geometry)] of the registered single vineyards. Two carry a German and an Italian name in one field."""
    rows = []
    for p, g in json_rows(raw / "bolzano-vigna.json"):
        name = re.sub(r"\s*-\s+", " / ", title(field(p, "NAME_DE")))
        rows.append((re.sub(r"(?<=\s)(Und|Von)(?=\s)", lambda m: m[0].lower(), name), g))
    if len(rows) != 85 or len({name for name, _ in rows}) != 85:
        raise ValueError(f"Expected 85 Vigne with names of their own, got {len(rows)}")
    return rows


def vigna_layer(raw, o):
    return unit_layer([(name, o, "Vigna", VIGNA_SOURCE, "CC0-1.0", g) for name, g in read_vigna(raw)], VIGNA_FILE, "#d9825b", 0.3)


def pick(entry, zones, eu, territory):
    """(geometry, regions) for one name: regional when it covers the whole zone, else EU_PDO, else None."""
    parts = {}
    for name in entry["names"]:
        parts.update(zones.get((key(name), entry["scheme"]), {}))
    outline = eu.get(file_tail(entry["number"])) if entry["scheme"] == "PDO" else None
    if parts:
        if outline is None:
            # Nothing independent shows whether the zone crosses a border, so a partial shape could pass as whole.
            return (s.union_all(list(parts.values())), sorted(parts)) if WHOLE & set(map(key, entry["names"])) else (None, sorted(parts))
        cover = s.union_all([territory[r] for r in parts]).buffer(0.03)
        if outline.difference(cover).area <= outline.area * 0.03:
            return s.union_all(list(parts.values())), sorted(parts)
    return outline, []


def simplify(geometry, tolerance, grid=0.00001):
    """Simplify in metres; refuse a result that moves more than 1% of the area."""
    flat = transform(TO_METRES, geometry)
    simple = s.make_valid(s.simplify(flat, tolerance, preserve_topology=True))
    if flat.symmetric_difference(simple).area > flat.area * 0.01:
        return simplify(geometry, tolerance / 2, grid) if tolerance > 2 else geometry
    return s.orient_polygons(clean(s.set_precision(transform(TO_DEGREES, simple), grid)))


def km2(geometry):
    return transform(TO_METRES, geometry).area / 1e6


def share_labels(features):
    """Origins with the same outline would stack their names on one point and show a single one: write them together.
    No-break spaces keep one name per line; the map otherwise breaks labels at every space."""
    groups = {}
    for f in features:
        if f["geometry"]["type"] != "Point":
            groups.setdefault(json.dumps(f["geometry"]), []).append(f["properties"]["id"])
    points = {f["properties"]["id"]: f["properties"] for f in features if f["geometry"]["type"] == "Point"}
    for ids in groups.values():
        if len(ids) > 1:
            names = sorted((points[i]["name"] for i in ids), key=lambda n: (len(n), n))
            for i in ids:
                points[i]["label"] = ""
            points[ids[0]]["label"] = "\n".join(n.replace(" ", "\u00a0") for n in names)
    return features


def feature(o, geometry, label=""):
    b = o["boundary"]
    return dict(type="Feature", geometry=mapping(geometry), properties=dict(
        id=o["id"], origin_id=o["id"], name=o["name"], D_DO=o["name"], label=label, kind=o["designation"],
        color=COLORS[o["designation"]], approx=b["approx"], source=b["source"]["name"],
        source_url=b["source"]["url"], source_type=b["source"]["type"], license=b["license"],
        **({"fill_opacity": 0} if o["designation"] == "IGT" or km2(geometry) > FILL_MAX_KM2 else {})))


def region_of(entry):
    own = set(map(key, entry["names"]))
    return next((r for r, wanted in NAMED.items() if own & set(map(key, wanted))), NATIONAL)


def origin(entry, term, geometry, regions):
    name = entry["names"][0]
    region = region_of(entry)
    sources = [REGIONS[r] for r in regions]
    source = dict(name=" · ".join(x["name"] for x in sources), url=sources[0]["url"], type="official",
                  accessed=ACCESSED) if sources else EU_SOURCE
    register = dict(name="European Commission · eAmbrosia", type="official", accessed=ACCESSED,
                    url=f"https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/details/{entry['gi']}")
    return dict(
        id=slug(name), country="IT", region_id=region, name=name, designation=term,
        geography=dict(term=term, description="이 지도에는 이 명칭의 생산 구역 외곽만 표시합니다. 개별 포도밭이나 소유 경계가 아닙니다."),
        wine=dict(terms=[], description="와인 종류와 라벨 표기 조건은 이 원산지의 생산 규정에서 확인할 수 있습니다."),
        units_status="not_collected",
        boundary=dict(url=f"/data/{region}.geojson", meaning="appellation", source=source,
                      license=" / ".join(sorted({x["license"] for x in sources})) or CC_BY, approx=not sources,
                      bbox=[round(v, 5) for v in geometry.bounds], **({} if sources else {"note": EU_NOTE})),
        sources=[register] + ([source] if source is not EU_SOURCE else []))


def collection(rows):
    """Largest first, so the smallest zone is on top and takes the click."""
    features = []
    for o, g in sorted(rows, key=lambda row: -km2(row[1])):
        point = g.representative_point()
        features += [feature(o, g), feature(o, s.set_precision(point, 0.00001), o["name"])]
    return dict(type="FeatureCollection", features=share_labels(features))


def keep_existing(catalog, origins):
    """Hand-written entries keep their text and gain the outline; any other id already in use stops the build."""
    existing = {o["id"]: o for o in catalog["origins"]}
    result = []
    for o in origins:
        old = existing.get(o["id"])
        if old and o["id"] in KEEP_TEXT:
            # The region follows the file that draws the outline, so the selection is highlighted there.
            o = {**old, "region_id": o["region_id"], "boundary": o["boundary"]}
        elif old and old["region_id"] not in {*NAMED, NATIONAL}:
            raise ValueError(f"Origin id already used: {o['id']}")
        result.append(o)
    return result


def unit_layer(rows, file, color, tolerance):
    """rows: (name, origin, kind, source, license, geometry), drawn largest first so the smallest takes the click."""
    units, features = [], []
    for name, o, kind, source, license, geometry in sorted(rows, key=lambda r: -r[5].area):
        geometry = simplify(geometry, tolerance)
        unit = dict(id=f"{o['id']}-{slug(kind)}-{slug(name)}", origin_id=o["id"], name=name, kind=kind, sources=[source],
                    boundary=dict(url=f"/data/{file}", meaning="geographical_unit", source=source, license=license,
                                  approx=False, bbox=[round(v, 5) for v in geometry.bounds]))
        units.append(unit)
        props = dict(id=unit["id"], origin_id=o["id"], name=name, kind=kind, color=color, approx=False,
                     source_type="official", source_url=source["url"], license=license)
        point = s.set_precision(geometry.representative_point(), 0.00001)
        features += [dict(type="Feature", properties=props, geometry=mapping(g)) for g in (geometry, point)]
    if len({u["id"] for u in units}) != len(units):
        raise ValueError(f"{file}: repeated unit id")
    return units, dict(type="FeatureCollection", features=features)


def with_units(origin, term, description):
    origin["geography"] = dict(term=term, description=description)
    origin["units_status"] = "complete"


def territories(zones):
    """Administrative regions already in the product, used only for the cross-border check."""
    rows = json.loads((OUT / "italy-context.geojson").read_text())["features"]
    result = {f["properties"]["name"]: s.make_valid(shape(f["geometry"])) for f in rows if f["geometry"]["type"] != "Point"}
    # The rules of the Mitterberg IGT cover the whole province of Bolzano.
    if mitterberg := zones.get((key("Mitterberg"), "PGI")):
        result["Alto Adige"] = mitterberg["Alto Adige"]
    return result


def write(path, value, **options):
    path.write_text(json.dumps(value, ensure_ascii=False, **options) + "\n")


def build(raw, enabled, handoff):
    refused = [r for r in enabled if not REGIONS[r]["licensed"]]
    if refused:
        raise ValueError(f"Read the dataset licence first, then set licensed=True: {refused}")
    from pypdf import PdfReader
    terms = read_terms("\n".join(p.extract_text(extraction_mode="layout") for p in PdfReader(raw / "elenco-dop.pdf").pages))
    register = read_register(json.loads((raw / "eambrosia.json").read_text()))
    eu = read_eu(raw / "EU_PDO.gpkg")
    zones, layer_terms = read_regions(raw, enabled)
    # The paper counts 408 Italian PDOs. A short file is a broken download, not a smaller country.
    if len(eu) != 408 or len(terms) < 400 or len(register) < 480:
        raise ValueError(f"Unexpected counts: EU_PDO {len(eu)}, MASAF {len(terms)}, eAmbrosia {len(register)}")
    territory = territories(zones)
    if missing := set(enabled) - set(territory):
        raise ValueError(f"No territory for {missing}")
    rows, by_name, skipped, matched = {}, {}, [], set()
    for entry in register:
        name = entry["names"][0]
        matched |= {(key(n), entry["scheme"]) for n in entry["names"]}
        if fold(name) in EXISTING:
            continue
        # An existing entry decides which registered spelling comes first.
        entry["names"].sort(key=lambda n: slug(n) not in KEEP_TEXT)
        entry["names"][0] = KEEP_TEXT.get(slug(entry["names"][0]), entry["names"][0])
        name, number = entry["names"][0], file_tail(entry["number"])
        listed = [layer_terms[key(n)] for n in entry["names"] if key(n) in layer_terms]
        term = "IGT" if entry["scheme"] == "PGI" else terms.get(number) or MORE_TERMS.get(number) or next(iter(listed), None)
        geometry, regions = pick(entry, zones, eu, territory)
        if not term or geometry is None:
            reason = "no DOC/DOCG term found" if not term else (
                f"only {', '.join(regions)} has a layer; whole extent unconfirmed" if regions else "no licensed boundary found")
            skipped.append(dict(name=name, scheme=entry["scheme"], number=entry["number"], reason=reason))
            continue
        geometry = simplify(geometry, *(
            (NATIONAL_OFFICIAL if regions else NATIONAL_APPROX, 0.0001) if region_of(entry) == NATIONAL else (TOLERANCE,)))
        o = origin(entry, term, geometry, regions)
        if o["id"] in rows:
            o["id"] += "-" + term.lower()
        if o["id"] in rows:
            raise ValueError(f"Duplicate id {o['id']}")
        rows[o["id"]] = (o, geometry)
        by_name.update({key(n): o for n in entry["names"]})
    for region, wanted in NAMED.items():
        if lost := [n for n in wanted if by_name.get(key(n), {}).get("region_id") != region]:
            raise ValueError(f"{region}: missing {lost}")
    sottozone, uga = [], []
    for name, parent, region, geometry in read_subzones(raw, enabled):
        o, layer = by_name[key(parent)], REGIONS[region]
        with_units(o, "Sottozona", "Sottozona는 생산 규정에 정해진 하위 구역입니다. 품질 등급이나 소유 경계가 아닙니다.")
        source = dict(name=layer["name"], url=layer["url"], type="official", accessed=ACCESSED)
        sottozone.append((name, o, "Sottozona", source, layer["license"], geometry))
    if "Alto Adige" in enabled:
        o = by_name[key("Alto Adige")]
        with_units(o, "UGA", "UGA는 생산 규정에 이름이 오른 추가 지리 단위입니다. 품질 등급이나 소유 경계가 아닙니다.")
        uga = [(name, o, "UGA", UGA_SOURCE, "CC0-1.0", geometry) for name, geometry in read_uga(raw)]
    layers = {file: unit_layer(units, file, color, tolerance) for file, units, color, tolerance in
              (("italy-subzones.geojson", sottozone, "#68c9bd", 30), ("alto-adige-uga.geojson", uga, "#a583b2", 3)) if units}
    if "Alto Adige" in enabled:
        layers[VIGNA_FILE] = vigna_layer(raw, o)
    units = [u for found, _ in layers.values() for u in found]
    origins = keep_existing(json.loads(CATALOG.read_text()), [o for o, _ in rows.values()])
    # Everything above can fail; files are written only after it all passed.
    sizes = {}
    for region in [*NAMED, NATIONAL]:
        path = OUT / f"{region}.geojson"
        write(path, collection([r for r in rows.values() if r[0]["region_id"] == region]), separators=(",", ":"))
        sizes[path.name] = path.stat().st_size
    for file, (_, features) in layers.items():
        write(OUT / file, features, separators=(",", ":"))
        sizes[file] = (OUT / file).stat().st_size
    handoff.mkdir(parents=True, exist_ok=True)
    write(handoff / "origins.json", dict(origins=origins, units=units), indent=2)
    count = lambda test: sum(1 for o in origins if test(o))
    write(handoff / "report.json", dict(
        accessed=ACCESSED, sources={f: dict(url=FILES[f], sha256=hashlib.sha256((raw / f).read_bytes()).hexdigest())
                                    for f in FILES if (raw / f).exists()},
        regions=list(enabled), counts={t: count(lambda o: o["designation"] == t) for t in COLORS},
        official=count(lambda o: not o["boundary"]["approx"]), approximate=count(lambda o: o["boundary"]["approx"]),
        units={k: len(u) for k, (u, _) in layers.items()}, bytes=sizes, skipped=skipped,
        unmatched_regional_names=sorted(k for k, scheme in zones if (k, scheme) not in matched and k not in EXISTING)), indent=2)
    print((handoff / "report.json").read_text())


def build_vigna(raw, handoff):
    """The Vigna file and its catalogue units alone, without the national sources."""
    o = next(o for o in json.loads(CATALOG.read_text())["origins"] if o["id"] == "alto-adige")
    units, features = vigna_layer(raw, o)
    write(OUT / VIGNA_FILE, features, separators=(",", ":"))
    handoff.mkdir(parents=True, exist_ok=True)
    write(handoff / "vigna.json", dict(units=units), indent=2)
    print(len(units), "Vigne")


def download(raw, enabled, only=""):
    raw.mkdir(parents=True, exist_ok=True)
    skip = tuple("bolzano" if r == "Alto Adige" else r.lower() for r in REGIONS if r not in enabled)
    for name, url in FILES.items():
        path = raw / name
        if path.exists() or name.startswith(skip) or only not in name:
            continue
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=300) as response:
            body = response.read()
        magic = {".gpkg": b"SQLite format 3", ".zip": b"PK", ".pdf": b"%PDF", ".json": (b"{", b"[")}[path.suffix]
        if not body.lstrip().startswith(magic):
            raise ValueError(f"{url} did not return {path.suffix}")
        path.write_bytes(body)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--raw", type=Path, default=RAW)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--regions", nargs="*", choices=list(REGIONS), default=[r for r, v in REGIONS.items() if v["licensed"]])
    parser.add_argument("--handoff", type=Path, default=HANDOFF, help="where origins.json and report.json go")
    parser.add_argument("--only-vigna", action="store_true")
    args = parser.parse_args()
    if args.download:
        download(args.raw, args.regions, "vigna" if args.only_vigna else "")
    if args.only_vigna:
        build_vigna(args.raw, args.handoff)
    else:
        build(args.raw, args.regions, args.handoff)

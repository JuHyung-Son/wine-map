# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""Austrian wine boundaries.

uv run scripts/build_austria.py pdo      # web/public/data/{wachau,kamptal,kremstal,austria}.geojson
uv run scripts/build_austria.py rieden [--noe FILE] [--bgld FILE...] [--catalog origins.json]
                                         # web/public/data/{wachau,kamptal,kremstal,niederoesterreich,burgenland}-rieden.geojson
uv run scripts/build_austria.py units    # content/origin-units/{niederoesterreich,burgenland}.json

`pdo` reads the Austrian part of the EU wine PDO inventory (Candiago et al. 2022). Its polygons follow
municipal borders, so every feature is marked approximate. `rieden` reads the official vineyard registers of
Niederösterreich and Burgenland, from saved responses or from the two state WFS. --catalog replaces the units
of the three named regions in an origins.json. The other Rieden go to content/origin-units/, which the web app
loads on first use. `units` rewrites only those files, from the committed GeoJSON.
"""
import argparse
import hashlib
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

import pyproj
import shapely as s
from shapely.geometry import mapping, shape

OUT = Path(__file__).resolve().parent.parent / "web/public/data"
UNITS_OUT = OUT.parent.parent.parent / "content/origin-units"
ACCESSED = "2026-12-22"

# A simplified WGS84 copy of EU_PDO.gpkg. The original on figshare was not reachable from the build machine.
PDO_COMMIT = "4a683412831f22e49c8bddc50f80859b547dfd24"
PDO_URL = f"https://raw.githubusercontent.com/AirDropFortheMOON21312/winemap/{PDO_COMMIT}/data/pdo_AT.geojson"
PDO_SHA256 = "545da4cc5e0af2ca0989a82cfad0336258fe6716b58329e696a6a0456a91af60"
PDO_SOURCE = "Candiago et al. 2022 · EU wine PDO inventory"
PDO_SOURCE_URL = "https://doi.org/10.1038/s41597-022-01513-0"

# PDO file number: (id, name, category colour key in cartography.ts). None = a whole federal state, outline only.
PDOS = {
    "PDO-AT-A0205": ("wachau", "Wachau", "#e8ad66"),
    "PDO-AT-A0209": ("kamptal", "Kamptal", "#68c9bd"),
    "PDO-AT-A0208": ("kremstal", "Kremstal", "#ec94ac"),
    "PDO-AT-A0206": ("weinviertel", "Weinviertel", "#ffdc96"),
    "PDO-AT-A0233": ("wagram", "Wagram", "#c2d580"),
    "PDO-AT-A0210": ("traisental", "Traisental", "#62c4ef"),
    "PDO-AT-A0217": ("carnuntum", "Carnuntum", "#d9825b"),
    "PDO-AT-A0229": ("thermenregion", "Thermenregion", "#d4a1ef"),
    "PDO-AT-A0235": ("wien", "Wien", "#7a1631"),
    "PDO-AT-A0216": ("leithaberg", "Leithaberg", "#ef9278"),
    "PDO-AT-A0219": ("neusiedlersee", "Neusiedlersee", "#4d9276"),
    "PDO-AT-A0214": ("mittelburgenland", "Mittelburgenland", "#a4779b"),
    "PDO-AT-A0215": ("eisenberg", "Eisenberg", "#c49b3f"),
    # The inventory still uses the name this PDO had before it was renamed.
    "PDO-AT-A0226": ("vulkanland-steiermark", "Vulkanland Steiermark", "#91ce81"),
    "PDO-AT-A0228": ("suedsteiermark", "Südsteiermark", "#f1c362"),
    "PDO-AT-A0234": ("weststeiermark", "Weststeiermark", "#658eb7"),
    "PDO-AT-A0221": ("niederoesterreich", "Niederösterreich", None),
    "PDO-AT-A0207": ("burgenland", "Burgenland", None),
    "PDO-AT-A0225": ("steiermark", "Steiermark", None),
    "PDO-AT-A0218": ("kaernten", "Kärnten", None),
    "PDO-AT-A0223": ("oberoesterreich", "Oberösterreich", None),
    "PDO-AT-A0224": ("salzburg", "Salzburg", None),
    "PDO-AT-A0230": ("tirol", "Tirol", None),
    "PDO-AT-A0231": ("vorarlberg", "Vorarlberg", None),
}
COLORS = {origin: color for origin, _, color in PDOS.values()}
SOURCE_NAMES = {"PDO-AT-A0226": "Süd-Oststeiermark"}
CORE = ("wachau", "kamptal", "kremstal")

RIEDEN_ACCESSED = "2026-12-23"
RIEDEN_LICENSE = "https://creativecommons.org/licenses/by/4.0/"
NOE = dict(
    url="https://sdi.noe.gv.at/at.gv.noe.geoserver/OGD/wfs?request=GetFeature&version=1.1.0"
        "&typeName=OGD:RLF_WEINBAU_RIEDEN&srsName=EPSG:4326&outputFormat=application/json",
    name="Land Niederösterreich · Weinbau Rieden",
    page="https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476",
    credit="Datenquelle: Land Niederösterreich – data.noe.gv.at", box=(14.4, 47.4, 17.1, 49.1))
BGLD = dict(
    # The service never returns more than 1,000 objects, so the register takes two pages.
    url="https://haleconnect.com/ows/services/org.868.9f82bd65-a9da-4396-be1d-8617fe27b886_wfs?service=WFS&version=2.0.0"
        "&request=GetFeature&typeNames=elu:ExistingLandUseObject&namespaces=xmlns(elu,http://inspire.ec.europa.eu/schemas/elu/4.0)"
        "&count=1000&startIndex=",
    name="Land Burgenland · Weinbauriede Burgenland",
    page="https://geometadatensuche.inspire.gv.at/metadatensuche/srv/api/records/0d85d834-248b-41d6-b645-b95f57b1e2b3",
    credit="© Amt der Burgenländischen Landesregierung", box=(15.9, 46.8, 17.2, 48.2))
# Records in the two registers on RIEDEN_ACCESSED. A different count means a new edition to review.
COUNTS = dict(noe=3333, bgld=1315)
RIEDEN_FIELDS = {"KGNR", "KGNAME", "PGNAME", "PBNAME", "WEINBAURIEDE1", "WEINBAURIEDE2", "UMSETZUNG_STATUS"}
NO_SUBSITE = "keine Subriede"
UNNAMED = "Weinbauflur ohne Riednamen"  # vineyard land outside every Riede, one record per cadastral commune

# Weingesetz 2009 § 21 Abs. 3 defines each growing area by municipality or by political district.
# https://www.jusline.at/gesetz/weing/paragraf/21.pdf (in force since 2023-07-21)
MUNICIPALITIES = {
    "wachau": {"Aggsbach", "Bergern im Dunkelsteinerwald", "Dürnstein", "Mautern an der Donau", "Mühldorf",
               "Rossatz-Arnsdorf", "Spitz", "Weißenkirchen in der Wachau"},
    "kremstal": {"Krems an der Donau", "Droß", "Furth bei Göttweig", "Gedersdorf", "Paudorf", "Rohrendorf bei Krems",
                 "Senftenberg", "Stratzing"},
    "kamptal": {"Grafenegg", "Hadersdorf-Kammern", "Langenlois", "Lengenfeld", "Schönberg am Kamp", "Straß im Straßertale"},
    "wagram": {"Klosterneuburg", "Gerasdorf bei Wien", "Stetteldorf am Wagram"},
    "traisental": {"Atzenbrugg", "Sitzenberg-Reidling", "Würmla"},
}
DISTRICTS = {
    "Tulln": "wagram", "St. Pölten-Stadt": "traisental", "St. Pölten-Land": "traisental",
    "Bruck an der Leitha": "carnuntum",
    "Gänserndorf": "weinviertel", "Korneuburg": "weinviertel", "Mistelbach": "weinviertel", "Hollabrunn": "weinviertel", "Horn": "weinviertel",
    "Baden": "thermenregion", "Mödling": "thermenregion", "Neunkirchen": "thermenregion",
    "Wr. Neustadt-Stadt": "thermenregion", "Wr. Neustadt-Land": "thermenregion",
}
# Districts where the law names single municipalities; the others belong to the state-wide area only.
STATE_ONLY = {"Krems-Stadt", "Krems-Land", "Melk"}
GML, ELU, BASE = "{http://www.opengis.net/gml/3.2}", "{http://inspire.ec.europa.eu/schemas/elu/4.0}", "{http://inspire.ec.europa.eu/schemas/base/3.3}"
TO_METRES = pyproj.Transformer.from_crs(4326, 31259, always_xy=True).transform
TO_WGS = pyproj.Transformer.from_crs(31259, 4326, always_xy=True).transform


def polygonal(geometry):
    """Repairs invalid rings and drops the lines and points that a repair can leave."""
    fixed = geometry if geometry.is_valid else s.make_valid(geometry)
    parts = [p for p in s.get_parts(s.get_parts(fixed)) if p.geom_type == "Polygon" and p.area]
    return s.orient_polygons(s.union_all(parts))


def label_point(area, preferred=None):
    if preferred is not None and area.contains(preferred):
        return preferred
    return s.set_precision(area.representative_point(), 0.000001)


def pair(props, area, label, text):
    """A polygon without text plus one label point, as the boundary layers expect."""
    return [dict(type="Feature", properties=dict(props, label=""), geometry=mapping(area)),
            dict(type="Feature", properties=dict(props, label=text), geometry=mapping(label))]


def pdo_features(data):
    rows = {f["properties"]["id"]: f for f in data["features"]}
    if len(data["features"]) != len(PDOS) or rows.keys() != PDOS.keys():
        raise ValueError(f"Expected the {len(PDOS)} Austrian PDOs, got {sorted(rows)}")
    result = {}
    for number, (origin, name, color) in PDOS.items():
        row = rows[number]["properties"]
        if row["name"] != SOURCE_NAMES.get(number, name):
            raise ValueError(f"{number} is {row['name']}, expected {name}")
        area = polygonal(shape(rows[number]["geometry"]))
        if area.is_empty or not s.box(9.5, 46.3, 17.2, 49.1).contains(area):
            raise ValueError(f"{name} is empty or outside Austria")
        props = dict(id=origin, origin_id=origin, name=name, D_DO=name, kind="g.U.", approx=True, pdo=number,
                     bbox=[round(v, 6) for v in area.bounds], source=PDO_SOURCE, source_url=PDO_SOURCE_URL,
                     source_type="secondary", license="CC BY 4.0", accessed=ACCESSED)
        props |= dict(color=color) if color else dict(fill_opacity=0)
        result[origin] = pair(props, area, label_point(area, s.Point(row["lx"], row["ly"])), name)
    return result


def write(path, features, **meta):
    data = dict(type="FeatureCollection", **meta, features=features)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def build_pdo(raw, out=OUT):
    if hashlib.sha256(raw).hexdigest() != PDO_SHA256:
        raise ValueError("The PDO file changed")
    features = pdo_features(json.loads(raw))
    files = {origin: features[origin] for origin in CORE}
    files["austria"] = [f for origin, rows in features.items() if origin not in CORE for f in rows]
    for name, rows in files.items():
        write(out / f"{name}.geojson", rows, attribution=PDO_SOURCE, source=PDO_URL, source_sha256=PDO_SHA256,
              license="https://creativecommons.org/licenses/by/4.0/",
              modifications="Simplified copy of EU_PDO.gpkg in WGS84; split by region, label points added.")


def slug(text):
    text = text.lower().translate(str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "ß": "ss"}))
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def growing_area(municipality, district):
    """The § 21 growing area of a Lower Austrian municipality; the state-wide area where the law names no other."""
    named = [origin for origin, places in MUNICIPALITIES.items() if municipality in places]
    if named:
        return named[0]
    if district in DISTRICTS:
        return DISTRICTS[district]
    if district in STATE_ONLY:
        return "niederoesterreich"
    raise ValueError(f"Unknown district {district} ({municipality})")


def riede(source, identity, site, sub, origin, geometry, **more):
    props = dict(id=identity, origin_id=origin, name=sub or site, kind="Ried", **more, approx=False,
                 label_min_zoom=14 if sub else 13)
    if color := COLORS[origin]:
        props["color"] = color
    if sub:
        props["parent"] = site
    area = display(geometry)
    if not s.box(*source["box"]).contains(area):
        raise ValueError(f"{identity} is outside its state")
    return props, area


def noe_rieden(data):
    if len(data["features"]) != COUNTS["noe"] or data.get("totalFeatures") != COUNTS["noe"]:
        raise ValueError(f"Expected {COUNTS['noe']} Rieden, got {len(data['features'])}")
    for f in data["features"]:
        p = f["properties"]
        if missing := RIEDEN_FIELDS - p.keys():
            raise ValueError(f"Rieden fields changed: {sorted(missing)}")
        site, sub = (" ".join((p[k] or "").split()) for k in ("WEINBAURIEDE1", "WEINBAURIEDE2"))
        sub = "" if sub == NO_SUBSITE else sub
        if not site or not f["geometry"]:
            raise ValueError(f"Riede without a name or shape: {f.get('id')}")
        if p["UMSETZUNG_STATUS"] != "Verordnung":
            raise ValueError(f"{site} is not in force: {p['UMSETZUNG_STATUS']}")
        if site == UNNAMED:
            continue
        identity = "-".join(filter(None, ["at-ried", str(p["KGNR"]), slug(site), slug(sub)]))
        yield riede(NOE, identity, site, sub, growing_area(p["PGNAME"], p["PBNAME"]), shape(f["geometry"]),
                    municipality=p["PGNAME"], cadastral=p["KGNAME"])


def bgld_rieden(pages):
    """The register names no municipality, so a Riede gets the state-wide area (all of Burgenland, § 21) and nothing smaller."""
    objects = [o for page in pages for o in ET.fromstring(page).iter(f"{ELU}ExistingLandUseObject")]
    if len(objects) != COUNTS["bgld"]:
        raise ValueError(f"Expected {COUNTS['bgld']} Rieden, got {len(objects)}")
    for o in objects:
        code, name = o.findtext(f".//{BASE}localId"), " ".join((o.findtext(f"{GML}name") or "").split())
        combined = re.fullmatch(r"Riedname: (.+) \| Subriedname: (.+)", name)
        if not name or not re.fullmatch(r"\d{9}", code or "") or ("|" in name and not combined):
            raise ValueError(f"Unexpected record {code}: {name}")
        site, sub = combined.groups() if combined else (name, "")
        rings = []
        for polygon in o.iter(f"{GML}Polygon"):
            if not polygon.get("srsName", "").endswith("/EPSG/0/4326"):
                raise ValueError("Unexpected coordinate system")
            # EPSG:4326 lists latitude first.
            shell, *holes = [[(float(x), float(y)) for y, x in zip(v[::2], v[1::2], strict=True)]
                             for v in (r.text.split() for r in polygon.iter(f"{GML}posList"))]
            rings.append(s.Polygon(shell, holes))
        yield riede(BGLD, f"at-ried-b{code}", site, sub, "burgenland", s.union_all([polygonal(r) for r in rings]))


def project(geometry, transform):
    return s.transform(geometry, transform, interleaved=False)


def display(geometry):
    """Simplify by up to 4 m (less for tiny vineyards), then store WGS84 with five decimals (about one metre)."""
    metric = polygonal(project(polygonal(geometry), TO_METRES))
    tolerance = 4
    while True:
        simple = polygonal(s.simplify(metric, tolerance))
        if not simple.is_empty and s.symmetric_difference(simple, metric).area <= metric.area * 0.03:
            break
        tolerance /= 2
        if tolerance < 0.1:
            raise ValueError("Simplification changed the area excessively")
    result = s.orient_polygons(polygonal(s.set_precision(project(simple, TO_WGS), 0.00001)))
    if result.is_empty or not result.is_valid:
        raise ValueError("Invalid display geometry")
    return result


def feature(properties, geometry):
    # Tuples of numpy floats would print 17 digits; five decimals match the grid.
    def trim(c):
        return [round(c[0], 5), round(c[1], 5)] if isinstance(c[0], float) else [trim(x) for x in c]
    g = mapping(geometry)
    return dict(type="Feature", properties=properties, geometry=dict(type=g["type"], coordinates=trim(g["coordinates"])))


def write_rieden(name, source, rows, out=OUT):
    features = []
    for props, area in sorted(rows, key=lambda r: r[0]["id"]):
        part = max(s.get_parts(area), key=lambda p: p.area)
        # The centre of the largest circle that fits, so the name stays clear of the edges.
        features += [feature(props, area), feature(props, s.Point(s.maximum_inscribed_circle(part, 0.00001).coords[0]))]
    write(out / f"{name}-rieden.geojson", features, attribution=source["credit"], source=source["url"], license=RIEDEN_LICENSE,
          accessed=RIEDEN_ACCESSED, modifications="Simplified (up to 4 m), reprojected to WGS84 where needed. Label points added.")


def units(rows, url, source):
    ref = dict(name=source["name"], url=source["page"], type="official", accessed=RIEDEN_ACCESSED)
    rows = sorted(rows, key=lambda r: r[0]["id"])
    # A list shows no parent or village, so the name carries the parent, and the village where two would read the same.
    names = Counter((p["name"], p.get("parent")) for p, _ in rows)
    for p, area in rows:
        detail = [p["parent"]] if "parent" in p else []
        # Burgenland names no village, so equal names stay equal there.
        if names[p["name"], p.get("parent")] > 1 and "cadastral" in p:
            detail.append(p["cadastral"])
        yield dict(id=p["id"], origin_id=p["origin_id"], name=p["name"] + (f" ({', '.join(detail)})" if detail else ""), kind="Ried",
                   **({"municipality": p["municipality"]} if "municipality" in p else {}),
                   boundary=dict(url=url, meaning="geographical_unit", source=ref, license="CC-BY-4.0", approx=False,
                                 bbox=[round(v, 5) for v in area.bounds]), sources=[ref])


def write_units(out=OUT, units_out=UNITS_OUT):
    """The Rieden outside the three named regions, with everything they share written once per state."""
    units_out.mkdir(parents=True, exist_ok=True)
    for name, source in (("niederoesterreich", NOE), ("burgenland", BGLD)):
        areas = json.loads((out / f"{name}-rieden.geojson").read_text())["features"][::2]
        rows = list(units([(f["properties"], shape(f["geometry"])) for f in areas], f"/data/{name}-rieden.geojson", source))
        shared = {k: v for k, v in rows[0]["boundary"].items() if k != "bbox"}
        listed = [{k: v for k, v in u.items() if k not in ("kind", "boundary", "sources")} | dict(bbox=u["boundary"]["bbox"]) for u in rows]
        text = ",\n".join(json.dumps(u, ensure_ascii=False, separators=(",", ":")) for u in listed)
        head = json.dumps(dict(kind="Ried", boundary=shared), ensure_ascii=False, separators=(",", ":"))
        (units_out / f"{name}.json").write_text(f'{head[:-1]},"units":[\n{text}\n]}}\n')


def build_rieden(noe, bgld, catalog=None, out=OUT):
    lower, east = list(noe_rieden(noe)), list(bgld_rieden(bgld))
    ids = Counter(p["id"] for p, _ in lower + east)
    if len(ids) != len(lower) + len(east):
        raise ValueError(f"Duplicate ids: {[i for i, n in ids.items() if n > 1]}")
    found = []
    for name in CORE:
        rows = [r for r in lower if r[0]["origin_id"] == name]
        write_rieden(name, NOE, rows, out)
        found += units(rows, f"/data/{name}-rieden.geojson", NOE)
    write_rieden("niederoesterreich", NOE, [r for r in lower if r[0]["origin_id"] not in CORE], out)
    write_rieden("burgenland", BGLD, east, out)
    if out == OUT:
        write_units()
    if catalog:
        content = json.loads(catalog.read_text())
        content["units"] = [u for u in content["units"] if u["origin_id"] not in CORE] + found
        for o in content["origins"]:
            if o["id"] in {p["origin_id"] for p, _ in lower + east}:
                o["units_status"] = "partial"
        catalog.write_text(json.dumps(content, ensure_ascii=False, indent=2) + "\n")
    print(Counter(p["origin_id"] for p, _ in lower + east))


def fetch(url):
    with urlopen(url, timeout=300) as response:
        return response.read()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["pdo", "rieden", "units"])
    parser.add_argument("--noe", type=Path)
    parser.add_argument("--bgld", type=Path, nargs="+")
    parser.add_argument("--catalog", type=Path)
    args = parser.parse_args()
    if args.command == "pdo":
        build_pdo(fetch(PDO_URL))
    elif args.command == "units":
        write_units()
    else:
        build_rieden(json.loads(args.noe.read_bytes() if args.noe else fetch(NOE["url"])),
                     [f.read_bytes() for f in args.bgld] if args.bgld else [fetch(BGLD["url"] + str(i)) for i in (0, 1000)], args.catalog)

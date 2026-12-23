# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/build_germany.py [--catalog origins.json]

Rheinland-Pfalz: every Einzellage of the Landwirtschaftskammer vineyard register (lwk:Weinlagen,
dl-de/by-2-0), 6 October 2021 edition, from the unmodified SQL dump that ldproxy publishes. Each
region outline is the union of its Einzellagen. Other states: the EU wine PDO inventory (Candiago et
al. 2022), drawn by municipality and already simplified by the winemap project.
Sources, licences and limits: docs/germany-sources-2026-12-22.md
"""
import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path
from urllib.request import urlopen

import pyproj
import shapely as s
from shapely.geometry import mapping, shape

OUT = Path(__file__).resolve().parents[1] / "web/public/data"
ACCESSED = "2026-12-22"
REGISTER = dict(
    url="https://raw.githubusercontent.com/ldproxy/ldproxy/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards/db/vineyards.dml.sql",
    sha256="dfaeaef5dbdbcd04f1f821f847f4e0f3f82f84e3ddb15a4b0f5e2fd2457f7c12")
PDO = dict(
    url="https://raw.githubusercontent.com/AirDropFortheMOON21312/winemap/4a683412831f22e49c8bddc50f80859b547dfd24/data/pdo_DE.geojson",
    sha256="f03308fbcb8c4cd8a876fad9274eb50c4d6ce21ec2abbdc16263bea3c2e60b7a")
REGISTER_PAGE = "https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html"
PDO_PAGE = "https://doi.org/10.1038/s41597-022-01513-0"
EDITION = "2021-10-06"
# Rows per region in the pinned edition. A different count means a different file.
COUNTS = {"Mosel": 464, "Rheinhessen": 412, "Pfalz": 326, "Nahe": 251, "Mittelrhein": 95, "Ahr": 38}
# Category keys of SOURCE_COLORS in web/src/map/cartography.ts, one per Bereich.
BEREICHE = {
    "Mosel": {"Burg Cochem": "#e8ad66", "Bernkastel": "#68c9bd", "Ruwer": "#ec94ac", "Saar": "#b9a5ee", "Obermosel": "#c2d580"},
    "Rheinhessen": {"Bingen": "#e8ad66", "Nierstein": "#68c9bd", "Wonnegau": "#ec94ac"},
    "Pfalz": {"Mittelhaardt/Deutsche Weinstraße": "#e8ad66", "Südliche Weinstraße": "#68c9bd"},
    "Nahe": {"Nahetal": "#e8ad66"}, "Mittelrhein": {"Loreley": "#e8ad66"}, "Ahr": {"Walporzheim/Ahrtal": "#e8ad66"},
}
# The register abbreviates these names to fit its columns.
FULL_BEREICH = {"Mittelhaardt/Dt. Weinstraße": "Mittelhaardt/Deutsche Weinstraße", "Mittelhaardt/Dt.": "Mittelhaardt/Deutsche Weinstraße",
                "Südl. Weinstraße": "Südliche Weinstraße"}
REGISTER_NOTE = "2021년 10월 6일자 명부에 등록된 밭을 합친 범위입니다. 그 뒤의 변경은 반영하지 않았습니다."
# The dump has no row for Scharzhofberg, and vineyards in Saarland and North Rhine-Westphalia are
# in other states' registers.
NOTES = {"Mosel": REGISTER_NOTE + " 자를란트주의 밭과 샤르츠호프베르크(Scharzhofberg)는 원본에 없어 빠져 있습니다.",
         "Mittelrhein": REGISTER_NOTE + " 노르트라인베스트팔렌주의 밭은 원본에 없어 빠져 있습니다."}
OTHERS = {
    "PDO-DE-A1273": ("Rheingau", "#4d9276"), "PDO-DE-A1268": ("Hessische Bergstraße", "#ec94ac"),
    "PDO-DE-A1267": ("Franken", "#f1c362"), "PDO-DE-A1276": ("Württemberg", "#c66d4d"),
    "PDO-DE-A1264": ("Baden", "#658eb7"), "PDO-DE-A1275": ("Saale-Unstrut", "#c2d580"), "PDO-DE-A1277": ("Sachsen", "#d4a1ef"),
}
TO_UTM = pyproj.Transformer.from_crs(4326, 25832, always_xy=True).transform
TO_WGS = pyproj.Transformer.from_crs(25832, 4326, always_xy=True).transform


def project(geometry, transform):
    return s.transform(geometry, lambda x, y: transform(x, y), interleaved=False)


def slug(name):
    name = name.lower().replace("ß", "ss").replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()).strip("-")


def download(source):
    with urlopen(source["url"], timeout=300) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != source["sha256"]:
        raise ValueError(f"Unexpected content: {source['url']}")
    return data.decode()


def parse_register(sql):
    """Rows of the PostgreSQL COPY block as dicts; \\N becomes None."""
    head = re.search(r"^COPY public\.vineyards \((.+?)\) FROM stdin;\n", sql, re.M)
    if not head:
        raise ValueError("No vineyard table")
    body = sql[head.end():sql.index("\n\\.", head.end())]
    names = head[1].split(", ")
    rows = [dict(zip(names, (None if v == "\\N" else v for v in line.split("\t")), strict=True)) for line in body.split("\n")]
    return [r | {"geometry": s.from_wkb(r.pop("wkb_geometry"))} for r in rows]


def bereich(value):
    name = re.sub(r"^(Bereich|Ber\.) ", "", value)
    return FULL_BEREICH.get(name, name)


def polygonal(geometry):
    parts = [p for p in s.get_parts(s.make_valid(geometry)) for p in s.get_parts(p) if p.geom_type == "Polygon"]
    return s.union_all(parts)


def display(geometry, tolerance, limit):
    """Simplify in metres (less for tiny vineyards), then store WGS84 with five decimals (about one metre)."""
    simple = polygonal(s.simplify(geometry, tolerance))
    while s.symmetric_difference(simple, geometry).area > geometry.area * limit:
        tolerance /= 2
        if tolerance < 0.1:
            raise ValueError("Simplification changed the area excessively")
        simple = polygonal(s.simplify(geometry, tolerance))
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


def label_point(geometry):
    part = max(s.get_parts(geometry), key=lambda p: p.area)
    point = part.centroid if part.contains(part.centroid) else part.representative_point()
    return point


def bounds(geometry):
    return [round(v, 5) for v in geometry.bounds]


def write(name, features, **meta):
    data = dict(type="FeatureCollection", **meta, features=features)
    (OUT / f"{name}.geojson").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def register_regions(rows):
    counts = {name: sum(r["anbaugebie"] == name for r in rows) for name in COUNTS}
    if counts != COUNTS or len(rows) != sum(COUNTS.values()) or len({r["wlg_nr"] for r in rows}) != len(rows):
        raise ValueError(f"Unexpected register rows: {counts}")
    if {r["datum"] for r in rows} != {EDITION}:
        raise ValueError("Unexpected register edition")
    meta = dict(attribution="Weinlagen © Landwirtschaftskammer Rheinland-Pfalz, dl-de/by-2-0, data edited", source=REGISTER_PAGE,
                license="https://www.govdata.de/dl-de/by-2-0", edition=EDITION)
    regions = {}
    for name in COUNTS:
        origin, areas, features, units = slug(name), [], [], []
        for r in sorted((r for r in rows if r["anbaugebie"] == name), key=lambda r: int(r["wlg_nr"])):
            source = polygonal(r["geometry"])
            areas.append(source)
            # Registered vineyard land that belongs to no Einzellage counts towards the region only.
            if r["wlg_name"].startswith(("Einzellagenfrei", "ELfrei")):
                continue
            area = display(source, 4, 0.03)
            part = bereich(r["bereich"])
            props = dict(id=f"de-lage-{r['wlg_nr']}", origin_id=origin, name=" ".join(r["wlg_name"].split()), kind="Einzellage",
                         color=BEREICHE[name][part], bereich=part, grosslage=" ".join(r["grosslage"].split()),
                         municipality=r["gemeinde"][0].upper() + r["gemeinde"][1:], approx=False, label_min_zoom=12)
            features += [feature(props, area), feature(props, label_point(area))]
            units.append((props["id"], re.sub(r"\s*\(", " (", " ".join(r["suchfeld_1"].split())), bounds(area)))
        # Close paths and streams between neighbouring vineyards, up to 30 m wide.
        whole = display(s.union_all(areas).buffer(15, join_style="mitre").buffer(-15, join_style="mitre"), 12, 0.05)
        write(f"{origin}-einzellagen", features, modifications="Reprojected to WGS84 and simplified (up to 4 m). Label points added.", **meta)
        write(origin, [feature(dict(id=origin, origin_id=origin, name=name, kind="Anbaugebiet", label="", approx=False), whole)],
              modifications="Union of the registered Einzellagen, gaps up to 30 m closed, reprojected and simplified (up to 12 m).", **meta)
        regions[name] = (whole, units)
    return regions


def other_regions(data):
    found = {f["properties"]["id"]: f for f in data["features"]}
    features, regions = [], {}
    for file_number, (name, color) in OTHERS.items():
        row = found[file_number]
        if row["properties"]["name"] != name:
            raise ValueError(f"{file_number} is not {name}")
        area = s.orient_polygons(polygonal(shape(row["geometry"])))
        props = dict(id=slug(name), origin_id=slug(name), name=name, kind="Anbaugebiet", color=color, approx=True, file_number=file_number)
        # The polygon keeps an empty label so that a region of several parts is named once.
        features += [feature(props | dict(label=""), area), feature(props | dict(label=name), label_point(area))]
        regions[name] = area
    write("germany", features, attribution="Candiago et al. (2022), EU wine PDO inventory, simplified", source=PDO_PAGE,
          license="https://creativecommons.org/licenses/by/4.0/",
          modifications="Simplified by the winemap project. German regions outside Rheinland-Pfalz selected; label points added.")
    return regions


def catalog(register, others):
    """Origins and units for content/origins.json."""
    lwk = dict(name=f"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen ({EDITION})", url=REGISTER_PAGE, type="official", accessed=ACCESSED)
    study = dict(name="Candiago et al. (2022) · EU wine PDO inventory", url=PDO_PAGE, type="secondary", accessed=ACCESSED)
    wine = dict(terms=[], description="와인 종류와 라벨 표기 조건은 이 원산지의 생산 규정에서 확인할 수 있습니다.")

    def origin(name, region, area, file, source, licence, approx, description, status, note):
        return dict(id=slug(name), country="DE", region_id=region, name=name, designation="g.U.",
                    geography=dict(term="Einzellage", description=description), wine=wine, units_status=status,
                    boundary=dict(url=f"/data/{file}.geojson", meaning="appellation", source=source, license=licence, approx=approx,
                                  bbox=bounds(area), note=note), sources=[source])
    origins, units = [], []
    for name, (area, rows) in register.items():
        origins.append(origin(name, slug(name), area, slug(name), lwk, "dl-de/by-2-0", False,
            "아인첼라게(Einzellage)는 포도밭 명부에 이름과 경계가 등록된 단일 포도밭입니다. 품질 등급이나 생산자의 소유 경계를 뜻하지 않습니다.", "partial",
            NOTES.get(name, REGISTER_NOTE)))
        units += [dict(id=i, origin_id=slug(name), name=n, kind="Einzellage",
                       boundary=dict(url=f"/data/{slug(name)}-einzellagen.geojson", meaning="geographical_unit", source=lwk,
                                     license="dl-de/by-2-0", approx=False, bbox=box), sources=[lwk]) for i, n, box in rows]
    for name, area in others.items():
        origins.append(origin(name, "germany", area, "germany", study, "CC-BY-4.0", True,
            "아인첼라게(Einzellage)는 포도밭 명부에 이름과 경계가 등록된 단일 포도밭입니다. 이 산지의 단일 포도밭 경계는 아직 지도에 연결하지 않았습니다.",
            "not_collected", "2021년까지의 EU 자료를 시·읍·면 단위로 옮긴 참고 범위입니다. 실제 포도밭보다 훨씬 넓고, 현재 생산 규정의 경계와 다를 수 있습니다."))
    return dict(origins=origins, units=units)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", type=Path, help="also write the origins and units for content/origins.json")
    args = parser.parse_args()
    register = register_regions(parse_register(download(REGISTER)))
    others = other_regions(json.loads(download(PDO)))
    if args.catalog:
        args.catalog.write_text(json.dumps(catalog(register, others), ensure_ascii=False, separators=(",", ":")) + "\n")
    for name, area in [*((n, a) for n, (a, _) in register.items()), *others.items()]:
        c = label_point(area)
        print(name, bounds(area), [round(c.x, 3), round(c.y, 3)])

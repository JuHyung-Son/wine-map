# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/build_germany.py [--catalog origins.json]

The eight curated German regions, one file each; the other five are left out on purpose (AGENTS.md).
Mosel, Rheinhessen, Pfalz, Nahe and Ahr: a generalised outline around the vineyards of the
Landwirtschaftskammer register (lwk:Weinlagen, dl-de/by-2-0), 6 October 2021 edition, from the
unmodified SQL dump that ldproxy publishes. Rheingau, Franken and Baden: the EU wine PDO inventory
(Candiago et al. 2022), drawn by municipality and already simplified by the winemap project.
Sources, licences and limits: docs/germany-sources-2026-12-22.md
"""
import argparse
import hashlib
import json
import re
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
# Colours are category keys of SOURCE_COLORS in web/src/map/cartography.ts, one per region.
# Rheinhessen comes last: where two outlines meet, the larger region gives way.
RHINELAND = {"Mosel": "#658eb7", "Pfalz": "#d9825b", "Nahe": "#a583b2", "Ahr": "#ec94ac", "Rheinhessen": "#e8ad66"}
MUNICIPAL = {"PDO-DE-A1273": ("Rheingau", "#c2d580"), "PDO-DE-A1267": ("Franken", "#c49b3f"), "PDO-DE-A1264": ("Baden", "#91ce81")}
# Metres. Vineyards up to twice CLOSE apart join; the outline then keeps MARGIN around them.
CLOSE, MARGIN, OPENING, TOLERANCE = 600, 60, 60, 30
MIN_PART = 200_000  # square metres; smaller detached parts are dropped
MIN_COVERAGE = 0.99  # share of the registered area that the outline must contain
REGISTER_NOTE = ("2021년 10월 6일자 명부에 등록된 밭을 감싸 단순하게 그린 외곽선입니다. 밭 사이의 약 1.2 km 이하 틈을 메워 실제 포도밭보다 넓고, "
                 "농업회의소가 발표한 경계가 아닙니다. 그 뒤의 변경은 반영하지 않았습니다.")
# The dump has no row for Scharzhofberg, and the vineyards in Saarland are in another state's register.
NOTES = {"Mosel": REGISTER_NOTE + " 자를란트주의 밭과 샤르츠호프베르크(Scharzhofberg)는 원본에 없어 빠져 있습니다."}
PDO_NOTE = "2021년까지의 EU 자료를 시·읍·면 단위로 옮긴 참고 범위입니다. 실제 포도밭보다 훨씬 넓고, 현재 생산 규정의 경계와 다를 수 있습니다."
TO_UTM = pyproj.Transformer.from_crs(4326, 25832, always_xy=True).transform
TO_WGS = pyproj.Transformer.from_crs(25832, 4326, always_xy=True).transform


def project(geometry, transform):
    return s.transform(geometry, lambda x, y: transform(x, y), interleaved=False)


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


def polygonal(geometry):
    parts = [p for p in s.get_parts(s.make_valid(geometry)) for p in s.get_parts(p) if p.geom_type == "Polygon"]
    return s.union_all(parts)


def generalise(land, neighbours):
    """One smooth outline around `land`, in metres: no holes, no slivers, clear of the finished `neighbours`."""
    area = land.buffer(CLOSE).buffer(MARGIN - CLOSE)
    if neighbours:
        # Simplifying moves the edge by up to TOLERANCE, so this gap keeps the two outlines apart.
        area = area.difference(s.union_all(neighbours).buffer(TOLERANCE + 10))
    area = area.buffer(-OPENING).buffer(OPENING)
    parts = [s.Polygon(p.exterior) for p in s.get_parts(area) if p.area >= MIN_PART]
    return s.simplify(s.union_all(parts), TOLERANCE)


def to_wgs(geometry):
    """WGS84 with five decimals (about one metre)."""
    return s.orient_polygons(polygonal(s.set_precision(project(geometry, TO_WGS), 0.00001)))


def check_outline(name, area, land, neighbours):
    """Report the outline as published; stop the build when it is broken, overlaps a neighbour or misses vineyards."""
    metric = project(area, TO_UTM)
    parts, holes = len(s.get_parts(area)), int(s.get_num_interior_rings(s.get_parts(area)).sum())
    coverage = land.intersection(metric).area / land.area
    print(f"{name}: {parts} parts, {holes} holes, {metric.area / 1e6:.1f} km2 around {land.area / 1e6:.1f} km2 of vineyards, {coverage:.2%} covered")
    if not area.is_valid or holes or coverage < MIN_COVERAGE or any(area.intersects(n) for n in neighbours):
        raise ValueError(f"Bad outline: {name}")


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


def write(name, area, color, approx, **meta):
    props = dict(id=name.lower(), origin_id=name.lower(), name=name, kind="Anbaugebiet", color=color, approx=approx)
    # The polygon keeps an empty label so that a region of several parts is named once.
    features = [feature(props | dict(label=""), area), feature(props | dict(label=name), label_point(area))]
    data = dict(type="FeatureCollection", **meta, features=features)
    (OUT / f"{name.lower()}.geojson").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def register_regions(rows):
    counts = {name: sum(r["anbaugebie"] == name for r in rows) for name in COUNTS}
    if counts != COUNTS or len(rows) != sum(COUNTS.values()) or len({r["wlg_nr"] for r in rows}) != len(rows):
        raise ValueError(f"Unexpected register rows: {counts}")
    if {r["datum"] for r in rows} != {EDITION}:
        raise ValueError("Unexpected register edition")
    outlines, regions = [], {}
    for name, color in RHINELAND.items():
        land = s.union_all([polygonal(r["geometry"]) for r in rows if r["anbaugebie"] == name])
        outlines.append(generalise(land, outlines))
        area = to_wgs(outlines[-1])
        check_outline(name, area, land, regions.values())
        regions[name] = area
        write(name, area, color, False, attribution="Weinlagen © Landwirtschaftskammer Rheinland-Pfalz, dl-de/by-2-0, data edited",
              source=REGISTER_PAGE, license="https://www.govdata.de/dl-de/by-2-0", edition=EDITION,
              modifications=f"Generalised outline of the registered vineyards, not a published boundary: gaps up to {2 * CLOSE} m filled, holes removed, "
                            f"parts under {MIN_PART // 10_000} ha dropped, cut back where it would overlap a neighbour, simplified ({TOLERANCE} m), "
                            "reprojected to WGS84. Label point added.")
    return regions


def municipal_regions(data):
    found = {f["properties"]["id"]: f for f in data["features"]}
    regions = {}
    for file_number, (name, color) in MUNICIPAL.items():
        row = found[file_number]
        if row["properties"]["name"] != name:
            raise ValueError(f"{file_number} is not {name}")
        area = regions[name] = s.orient_polygons(polygonal(shape(row["geometry"])))
        write(name, area, color, True, attribution="Candiago et al. (2022), EU wine PDO inventory, simplified", source=PDO_PAGE,
              license="https://creativecommons.org/licenses/by/4.0/",
              modifications="Simplified by the winemap project. One region selected; label point added.")
    return regions


def catalog(register, municipal):
    """Origins for content/origins.json."""
    lwk = dict(name=f"Landwirtschaftskammer Rheinland-Pfalz · Weinlagen ({EDITION})", url=REGISTER_PAGE, type="official", accessed=ACCESSED)
    study = dict(name="Candiago et al. (2022) · EU wine PDO inventory", url=PDO_PAGE, type="secondary", accessed=ACCESSED)

    def origin(name, area, source, licence, approx, note):
        return dict(id=name.lower(), country="DE", region_id=name.lower(), name=name, designation="g.U.",
                    geography=dict(term="Einzellage", description="아인첼라게(Einzellage)는 포도밭 명부에 이름과 경계가 등록된 단일 포도밭입니다. "
                                   "품질 등급이나 생산자의 소유 경계를 뜻하지 않으며, 이 지도에는 싣지 않았습니다."),
                    wine=dict(terms=[], description="와인 종류와 라벨 표기 조건은 이 원산지의 생산 규정에서 확인할 수 있습니다."), units_status="not_collected",
                    boundary=dict(url=f"/data/{name.lower()}.geojson", meaning="appellation", source=source, license=licence, approx=approx,
                                  bbox=bounds(area), note=note), sources=[source])
    return [*(origin(n, a, lwk, "dl-de/by-2-0", False, NOTES.get(n, REGISTER_NOTE)) for n, a in register.items()),
            *(origin(n, a, study, "CC-BY-4.0", True, PDO_NOTE) for n, a in municipal.items())]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalog", type=Path, help="also write the origins for content/origins.json")
    args = parser.parse_args()
    register = register_regions(parse_register(download(REGISTER)))
    municipal = municipal_regions(json.loads(download(PDO)))
    if args.catalog:
        args.catalog.write_text(json.dumps(catalog(register, municipal), ensure_ascii=False, separators=(",", ":")) + "\n")
    for name, area in {**register, **municipal}.items():
        c = label_point(area)
        print(name, bounds(area), [round(c.x, 3), round(c.y, 3)])

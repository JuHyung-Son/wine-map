# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Build content/us-avas.geojson: every current AVA in the UC Davis AVA project.

    curl -sL https://codeload.github.com/UCDavisLibrary/ava/tar.gz/refs/heads/master -o .tmp/ava.tgz
    mkdir -p .tmp/ava && tar xzf .tmp/ava.tgz -C .tmp/ava --strip 1
    uv run scripts/build_us_avas.py .tmp/ava --accessed YYYY-MM-DD

The data is CC0. Retired and superseded outlines (valid_end) are left out. At run
time the server keeps the TTB outline of an AVA it already has (.data/build/ava.geojson,
Napa, Sonoma and Willamette) and adds the rest from here.
"""
import argparse
import json
import math
from pathlib import Path

import shapely as s
from shapely.geometry import mapping, shape

from fetch_ava_sources import CATALOG
from fetch_sonoma_avas import CATALOG as SONOMA

OUT = Path(__file__).resolve().parents[1] / "content/us-avas.geojson"
# Upstream slips, each checked against the regulation text in the same file or 27 CFR part 9.
CFR = {"Comptche": "9.292"}
RENAME = {"Mount Pisgah, Polk County, Oregon": "Mt. Pisgah Polk County Oregon"}
WITHIN = {
    # 9.292(d): "not included within the North Coast viticultural area".
    "Comptche": [],
    "Green Valley of Russian River Valley": ["North Coast", "Northern Sonoma", "Russian River Valley", "Sonoma Coast"],
    "Lake Wisconsin": ["Upper Mississippi River Valley"],
    "West Sonoma Coast": ["North Coast", "Sonoma Coast"],
    "Wild Horse Valley": ["North Coast"],
}
SANTA_BARBARA = {"Santa Maria Valley", "Santa Ynez Valley", "Alisos Canyon"}


def region(name, within):
    for id, names in {**CATALOG, "sonoma": SONOMA}.items():
        if name in names:
            return id
    family = {name, *within}
    if "Paso Robles" in family:
        return "paso-robles"
    if family & SANTA_BARBARA:
        return "santa-barbara"
    if "Walla Walla Valley" in family:
        return "walla-walla"
    if "Finger Lakes" in family:
        return "finger-lakes"
    return "us-ava"


def simplify(area, name):
    """Drop detail that cannot be seen; small AVAs keep proportionally more."""
    tolerance = min(0.0015, max(0.00005, math.sqrt(area.area) * 0.004))
    while True:
        out = s.set_precision(s.simplify(area, tolerance), 1e-5)
        if out.is_valid and not out.is_empty and area.symmetric_difference(out).area < area.area * 0.01:
            return s.orient_polygons(out)
        tolerance /= 2
        if tolerance < 1e-6:
            raise ValueError("cannot simplify " + name)


def build(source, accessed):
    rows = {}
    for path in sorted((source / "avas").glob("*.geojson")):
        current = [f for f in json.loads(path.read_text())["features"]
                   if not f["properties"]["valid_end"] and not f["properties"]["removed"]]
        if len(current) != 1:
            raise ValueError(f"{path.name}: {len(current)} current outlines")
        p = current[0]["properties"]
        raw = p["name"].strip()
        name, cfr = RENAME.get(raw, raw), p["cfr_index"] or CFR[raw]
        within = WITHIN.get(raw, sorted(w.strip() for w in (p["within"] or "").split("|") if w.strip()))
        area = s.make_valid(shape(current[0]["geometry"]))
        west, south, east, north = area.bounds
        if area.geom_type not in ("Polygon", "MultiPolygon") or not (-161 < west < east < -66 and 18 < south < north < 50):
            raise ValueError("unexpected geometry: " + name)
        id = "ava-" + cfr.replace(".", "-")
        if id in rows:
            raise ValueError("duplicate " + id)
        rows[id] = dict(type="Feature", id=id, properties=dict(
            id=id, name=name, region=region(name, within), cfr=cfr, states=sorted(
                {{"Washington": "WA", "Tennessee": "TN"}.get(x.strip(), x.strip()) for x in p["state"].split("|")}),
            established=p["created"], Within=", ".join(within), Partially_Overlaps="", Status="Established",
            source_url="https://www.ecfr.gov/current/title-27/section-" + cfr), geometry=mapping(simplify(area, name)))
    rows["ava-9-32"]["properties"]["regions"] = ["napa", "sonoma"]  # Los Carneros, as in the TTB build
    names = {f["properties"]["name"] for f in rows.values()}
    if len(names) != len(rows):
        raise ValueError("duplicate name")
    for f in rows.values():
        unknown = set(filter(None, f["properties"]["Within"].split(", "))) - names
        if unknown:
            raise ValueError(f'{f["properties"]["name"]}: unknown parents {unknown}')
    features = sorted(rows.values(), key=lambda f: int(f["properties"]["cfr"].split(".")[1]))
    return dict(type="FeatureCollection", provenance=dict(
        source="UC Davis Library and DataLab · American Viticultural Areas Project",
        source_url="https://github.com/UCDavisLibrary/ava", license="CC0-1.0", accessed=accessed, output_crs="EPSG:4326",
        modifications="Current outlines only; simplified for display (under 1% of each area changed); names, parents and CFR numbers normalized."),
        features=features)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", type=Path)
    parser.add_argument("--accessed", required=True)
    args = parser.parse_args()
    data = build(args.source, args.accessed)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(OUT, len(data["features"]), "AVAs", OUT.stat().st_size, "bytes")

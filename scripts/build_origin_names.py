# /// script
# requires-python = ">=3.12"
# ///
"""uv run scripts/build_origin_names.py

New Zealand wine GIs and South African Wine of Origin names, as points and catalogue entries.

No open licence covers the official boundaries (docs/new-zealand-sources-2026-12-23.md and
docs/south-africa-sources-2026-12-23.md), so this script reads and writes no boundary: every feature
is a point from an openly licensed gazetteer, and every entry in content/origins.json says names_only.
scripts/convert_official_boundaries.py prepares the boundaries outside git for when permission exists.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLE = Path(__file__).with_name("origin_names.json")
OUT = ROOT / "web/public/data"
CATALOG = ROOT / "content/origins.json"
ACCESSED = "2026-12-23"

# Keys of SOURCE_COLORS in web/src/map/cartography.ts, one per level of the hierarchy.
COLORS = {"GI": "#ffdc96", "Overarching geographical unit": "#c2d580", "Geographical unit": "#c2d580",
          "Overarching region": "#e8ad66", "Region": "#e8ad66", "Subregion": "#e8ad66", "District": "#ffdc96"}
NZ_REGIONS = {"marlborough": "marlborough", "central-otago": "central-otago", "bannockburn": "central-otago",
              "hawkes-bay": "hawkes-bay", "central-hawkes-bay": "hawkes-bay"}
ZA_REGIONS = {"Stellenbosch": "stellenbosch", "Swartland": "swartland", "Walker Bay": "walker-bay"}
# The region's own label already names these on the map, so their points carry an empty label.
REGION_ORIGINS = {"nz-marlborough", "nz-central-otago", "nz-hawkes-bay", "za-stellenbosch", "za-swartland", "za-walker-bay"}

WO = dict(name="Vinpro · SAWIS, Wine of Origin System 2026-06-26",
          url="https://www.arcgis.com/home/item.html?id=d038d5ed1b9e4e54b86be7da14cf97fb", type="official", accessed=ACCESSED)
GAZETTEER = {
    "NZ": lambda p: dict(name=f"LINZ NZ Gazetteer · {p['name']} (CC BY 4.0)", url=f"https://gazetteer.linz.govt.nz/place/{p['id']}",
                         type="official", accessed=ACCESSED),
    "ZA": lambda p: dict(name=f"GeoNames · {p['name']} (CC BY 4.0)", url=f"https://www.geonames.org/{p['id']}",
                         type="secondary", accessed=ACCESSED),
}
LEVELS = {
    "Overarching geographical unit": "여러 지리 단위를 묶는 Wine of Origin 이름입니다.",
    "Geographical unit": "Wine of Origin 제도에서 가장 넓은 지리 단위입니다.",
    "Overarching region": "여러 지역(Region)을 묶는 Wine of Origin 이름입니다.",
    "Region": "Wine of Origin 제도의 지역(Region)입니다.",
    "Subregion": "Wine of Origin 제도의 하위 지역(Subregion)입니다.",
    "District": "Wine of Origin 제도의 디스트릭트(District)입니다.",
    "Ward": "Wine of Origin 제도에서 가장 작은 생산 구역인 와드(Ward)입니다.",
}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("'", "")).strip("-")


def located(entry, country, row):
    """Where the name is written. Never a boundary, a centre of one, or a vineyard location."""
    if row["place"]:
        entry["place"] = dict(center=row["place"]["center"], source=GAZETTEER[country](row["place"]))
    return entry


def origin(country, id_, region, row, designation, term, description, wine, status, sources):
    return located(dict(
        id=id_, country=country, region_id=region, name=row["name"], designation=designation, names_only=True,
        within=row["within"], geography=dict(term=term, description=description),
        wine=dict(terms=[designation], description=wine), units_status=status, boundary=None, sources=sources), country, row)


def check(table):
    """Every parent named in the table must itself be listed."""
    names = {row["name"] for row in table["ZA"] if row["level"] != "Ward"}
    for country, rows in table.items():
        known = names if country == "ZA" else {row["name"] for row in rows}
        for row in rows:
            if set(row["within"]) - known:
                raise ValueError(f"{row['name']}: unknown parent in {row['within']}")


def catalogue(table):
    check(table)
    origins, units = [], []
    for row in table["NZ"]:
        origins.append(origin(
            "NZ", "nz-" + row["slug"], NZ_REGIONS.get(row["slug"], "new-zealand"), row, "GI", "GI",
            "뉴질랜드 지식재산청(IPONZ)에 등록된 와인의 지리적 표시(GI)입니다.",
            "라벨에 GI 이름을 쓰는 조건은 지리적 표시 등록법과 IPONZ 등록부에서 확인할 수 있습니다.", "not_collected",
            [dict(name=f"IPONZ GI register · {row['name']} (GI {row['register']})",
                  url=f"https://www.iponz.govt.nz/get-ip/geographical-indications/register/{row['slug']}/",
                  type="official", accessed=ACCESSED)]))

    ids = {row["name"]: "za-" + slug(row["name"]) for row in table["ZA"] if row["level"] != "Ward"}
    # Lanseria lies in Gauteng, which has no geographical unit, so it is its own entry.
    wards = {}
    for row in table["ZA"]:
        if row["level"] == "Ward" and row["within"]:
            wards.setdefault(row["within"][-1], []).append(row)
    for row in table["ZA"]:
        ward = row["level"] == "Ward"
        if ward and row["within"]:
            continue
        inside = [] if ward else wards.get(row["name"], [])
        sources = [dict(name="Government Gazette · " + row["notice"][0], url=row["notice"][1], type="official", accessed=ACCESSED)
                   ] if "notice" in row else [WO]
        id_ = "za-" + slug(row["name"]) + ("-ward" if ward else "")
        origins.append(origin(
            "ZA", id_, ZA_REGIONS.get(row["name"], "south-africa"), row, "WO", row["level"], LEVELS[row["level"]],
            "라벨에 산지 이름을 쓰려면 포도가 100% 그 산지에서 나와야 합니다.", "complete" if inside else "not_collected", sources))
        units += [located(dict(id=f"{ids[row['name']]}-{slug(w['name'])}", origin_id=ids[row["name"]], name=w["name"], kind="Ward",
                               boundary=None, sources=[WO]), "ZA", w) for w in inside]
    return dict(origins=origins, units=units)


def points(entries, props):
    return [dict(type="Feature", properties=dict(id=e["id"], name=e["name"], label="" if e["id"] in REGION_ORIGINS else e["name"], **props(e), source=e["place"]["source"]["name"],
                                                 source_url=e["place"]["source"]["url"], license="CC-BY-4.0"),
                 geometry=dict(type="Point", coordinates=e["place"]["center"])) for e in entries if "place" in e]


def files(catalog, table):
    level = {"za-" + slug(r["name"]): r["level"] for r in table["ZA"] if r["level"] != "Ward"}
    region = {o["id"]: o["region_id"] for o in catalog["origins"]}
    out = {}
    for name in sorted(set(region.values())):
        out[name] = points([o for o in catalog["origins"] if o["region_id"] == name],
                           lambda o: dict(origin_id=o["id"], kind=level.get(o["id"], o["geography"]["term"]),
                                          color=COLORS.get(level.get(o["id"], "GI"), COLORS["GI"])))
        wards = points([u for u in catalog["units"] if region[u["origin_id"]] == name], lambda u: dict(origin_id=u["origin_id"], kind="Ward"))
        if wards:
            out[name + "-wards"] = wards
    return out


def main():
    table = json.loads(TABLE.read_text())
    new = catalogue(table)
    for name, features in files(new, table).items():
        data = dict(type="FeatureCollection", modifications="Places of the same name, or a main place inside; not boundaries.", features=features)
        (OUT / f"{name}.geojson").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(name, len(features))
    catalog = json.loads(CATALOG.read_text())
    mine = {o["id"] for o in catalog["origins"] if o["country"] in ("NZ", "ZA")}
    catalog["origins"] = [o for o in catalog["origins"] if o["id"] not in mine] + new["origins"]
    catalog["units"] = [u for u in catalog["units"] if u["origin_id"] not in mine] + new["units"]
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print("origins", len(new["origins"]), "units", len(new["units"]))


if __name__ == "__main__":
    main()

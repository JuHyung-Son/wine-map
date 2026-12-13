# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Build the Languedoc-Roussillon wine-basin outline.

The legal area is Code rural, annexe à l'article D665-16 (in force 2017-12-29):
all of Aude, Hérault and Pyrénées-Orientales, plus Gard except the listed cantons.
Commune geometry is IGN ADMIN EXPRESS COG (Licence Ouverte 2.0). Canton membership
is the INSEE COG 2014 commune file, which still carries those pre-2015 canton names.

    uv run scripts/build_lr_basin.py
"""
import csv
import hashlib
import json
import math
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from io import BytesIO, StringIO
from pathlib import Path

from shapely import make_valid
from shapely.geometry import Point, mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / ".data" / "raw" / "lr-basin"
OUT = ROOT / "web" / "public" / "data" / "languedoc-roussillon-basin.geojson"

LEGAL_URL = "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000036441438"
IGN_PAGE = "https://geoservices.ign.fr/adminexpress"
WFS = "https://data.geopf.fr/wfs/ows"
WFS_TYPE = "ADMINEXPRESS-COG.LATEST:commune"
INSEE_COMMUNES = "https://www.insee.fr/fr/statistiques/fichier/2560563/france2014-txt.zip"
INSEE_CANTONS = "https://www.insee.fr/fr/statistiques/fichier/2560563/canton2014-txt.zip"
INSEE_MOVES = "https://www.insee.fr/fr/statistiques/fichier/8740222/v_mvt_commune_2026.csv"
# Pinned so a replaced upstream file stops the build instead of silently moving the line.
SHA256 = {
    "france2014-txt.zip": "4e95d8122542822572c0130bddf019b73aaa3cc98416c71182486a267e42911e",
    "canton2014-txt.zip": "458ecd9d80ea69a88c0bc6af4c80f8e2bc1d3f07a27dc8b0d5d05783b0c390d4",
    "v_mvt_commune_2026.csv": "8b339fad8232e97233af3fd9468715af845e2cf8b14cb67b24d9a301ef8645f1",
}
# Annex names on the Languedoc-Roussillon row. "Nîmes" is resolved separately.
EXCLUDED_CANTONS = [
    "Aramon", "Bagnols-sur-Cèze", "Beaucaire", "Lussan", "Marguerittes",
    "Pont-Saint-Esprit", "Remoulins", "Rhony-Vidourle", "Roquemaure",
    "Saint-Gilles", "Vauvert", "Villeneuve-lès-Avignon", "La Vistrenque",
]
LABEL = "Languedoc-Roussillon basin\n(renamed Sud de France)"
LABEL_POINT = (3.7, 44.05)
WHOLE_DEPTS = ("11", "34", "66")
PAGE = 80
# Points the finished polygon must accept or reject. Nîmes is the annex's city
# canton, which is one commune and therefore one INAO parcel row can sit outside.
CHECKS = {
    "inside": {
        "carcassonne": (2.3491, 43.2130),
        "montpellier": (3.8767, 43.6108),
        "perpignan": (2.8948, 42.6887),
        "ales": (4.0810, 44.1270),
        "label": LABEL_POINT,
    },
    "outside": {
        "nimes": (4.3601, 43.8367),
        "beaucaire": (4.6433, 43.8081),
        "pont-saint-esprit": (4.6486, 44.2564),
        "bordeaux": (-0.5795, 44.8378),
        # Llívia is a Spanish municipality enclosed by Pyrénées-Orientales.
        "llivia": (1.980, 42.465),
    },
}


def fold(value: str) -> str:
    value = unicodedata.normalize("NFD", value or "")
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    cleaned = "".join(ch if ch.isalnum() else " " for ch in value.lower())
    return " ".join(cleaned.split())


def download(url: str, dest: Path) -> bytes:
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = dest.read_bytes() if dest.exists() else None
    if data is None:
        request = urllib.request.Request(url, headers={"User-Agent": "winegis-basin-build"})
        with urllib.request.urlopen(request, timeout=180) as response:
            data = response.read()
        dest.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    expected = SHA256.get(dest.name)
    if expected and digest != expected:
        raise SystemExit(f"{dest.name}: sha256 {digest}, want {expected}")
    return data


def read_zip_text(blob: bytes, name: str) -> str:
    with zipfile.ZipFile(BytesIO(blob)) as archive:
        return archive.read(name).decode("latin-1")


def excluded_communes_2014(communes_blob: bytes, cantons_blob: bytes) -> dict:
    rows = list(csv.DictReader(StringIO(read_zip_text(communes_blob, "france2014.txt")), delimiter="\t"))
    cantons = list(csv.DictReader(StringIO(read_zip_text(cantons_blob, "canton2014.txt")), delimiter="\t"))
    wanted = {fold(name) for name in EXCLUDED_CANTONS}
    wanted.add("vistrenque")  # INSEE keeps the article in ARTICLCT: "(La) Vistrenque"
    gard = [row for row in rows if row["DEP"] == "30" and row["ACTUAL"] == "1"]
    by_canton: dict[str, list[str]] = {}
    for row in gard:
        if fold(row["NCCCT"]) in wanted:
            by_canton.setdefault(row["NCCCT"].strip(), []).append(row["DEP"] + row["COM"])
    found = {fold(name) for name in by_canton}
    missing = [name for name in EXCLUDED_CANTONS if fold(name) not in found and fold(name) != "la vistrenque"]
    if "vistrenque" not in found:
        missing.append("La Vistrenque")
    if missing:
        raise SystemExit(f"INSEE 2014 has no Gard canton for: {missing}")
    # The annex says "Nîmes". COG 2014 has no canton of that exact name. The same
    # annex's Rhône row says "Nîmes ville", and the canton file has six
    # intra-communal cantons (Nîmes 1er–6e) that are only fractions of commune 30189.
    nimes = [row for row in cantons if row["DEP"] == "30" and fold(row["NCCENR"]).startswith("nimes ")]
    if len(nimes) != 6 or any(row["CHEFLIEU"] != "30189" for row in nimes):
        raise SystemExit("expected six Nîmes city cantons of commune 30189")
    if not any(row["ACTUAL"] == "1" and row["COM"] == "189" for row in rows if row["DEP"] == "30"):
        raise SystemExit("commune 30189 is missing from the INSEE 2014 commune file")
    codes = {code for group in by_canton.values() for code in group}
    codes.add("30189")
    if len(codes) != 111:
        raise SystemExit(f"excluded Gard communes: {len(codes)}, the annex resolves to 111")
    return {
        "codes": codes,
        "by_canton": {name: sorted(set(group)) for name, group in sorted(by_canton.items())},
        "nimes_cantons": [row["NCCENR"].strip() for row in nimes],
    }


def assert_no_mixed_merger(excluded: set[str], moves_blob: bytes) -> None:
    """An excluded 2014 commune that joins a different 2026 code would pull the
    outline the wrong way, because ADMIN EXPRESS only has the merged polygon."""
    lost = []
    for row in csv.DictReader(StringIO(moves_blob.decode("utf-8"))):
        code = row["COM_AV"]
        if code.startswith("30") and row["DATE_EFF"] > "2014-01-01" and code in excluded and row["COM_AP"] != code:
            lost.append(f"{row['DATE_EFF']} {code} {row['LIBELLE_AV']} -> {row['COM_AP']} {row['LIBELLE_AP']}")
    if lost:
        raise SystemExit("excluded Gard commune merged into another code:\n" + "\n".join(lost))


def fetch_communes(dep: str) -> dict:
    cache = RAW / f"communes-{dep}.geojson"
    if cache.exists():
        return json.loads(cache.read_text())
    features = []
    start = 0
    matched = None
    while True:
        query = urllib.parse.urlencode({
            "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature",
            "TYPENAMES": WFS_TYPE, "OUTPUTFORMAT": "application/json", "SRSNAME": "CRS:84",
            "CQL_FILTER": f"code_insee_du_departement='{dep}'", "COUNT": PAGE, "STARTINDEX": start,
        })
        request = urllib.request.Request(f"{WFS}?{query}", headers={"User-Agent": "winegis-basin-build"})
        with urllib.request.urlopen(request, timeout=180) as response:
            page = json.loads(response.read())
        if matched is None:
            matched = page.get("numberMatched")
        batch = page.get("features") or []
        features.extend(batch)
        if not batch or (matched is not None and len(features) >= matched):
            break
        start += len(batch)
    if matched is None or len(features) != matched:
        raise SystemExit(f"department {dep}: received {len(features)} communes, WFS matched {matched}")
    collection = {"type": "FeatureCollection", "features": features}
    cache.write_text(json.dumps(collection))
    return collection


def square_km(geom) -> float:
    latitude = geom.centroid.y
    return abs(geom.area) * 111_320 * (111_320 * math.cos(math.radians(latitude))) / 1_000_000


def round_coords(value, digits=4):
    if isinstance(value, list):
        if value and isinstance(value[0], (int, float)):
            return [round(float(value[0]), digits), round(float(value[1]), digits)]
        return [round_coords(item, digits) for item in value]
    return value


def parts(geom):
    if geom.geom_type == "Polygon":
        return [geom]
    if geom.geom_type == "MultiPolygon":
        return list(geom.geoms)
    if geom.geom_type == "GeometryCollection":
        found = []
        for item in geom.geoms:
            found.extend(parts(item))
        return found
    return []


def main() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    communes_blob = download(INSEE_COMMUNES, RAW / "france2014-txt.zip")
    cantons_blob = download(INSEE_CANTONS, RAW / "canton2014-txt.zip")
    moves_blob = download(INSEE_MOVES, RAW / "v_mvt_commune_2026.csv")
    resolved = excluded_communes_2014(communes_blob, cantons_blob)
    excluded = resolved["codes"]
    assert_no_mixed_merger(excluded, moves_blob)

    geometries = []
    counts = {}
    for dep in (*WHOLE_DEPTS, "30"):
        collection = fetch_communes(dep)
        kept = 0
        for feature in collection["features"]:
            code = feature["properties"]["code_insee"]
            if not code.startswith(dep):
                raise SystemExit(f"unexpected commune {code} while reading department {dep}")
            if dep == "30" and code in excluded:
                continue
            geom = make_valid(shape(feature["geometry"]))
            if geom.is_empty:
                raise SystemExit(f"{code}: empty commune geometry")
            geometries.append(geom)
            kept += 1
        counts[dep] = kept
    if counts["30"] != 239:
        raise SystemExit(f"Gard communes inside the basin: {counts['30']}, want 239")
    gard_codes = {feature["properties"]["code_insee"] for feature in json.loads((RAW / "communes-30.geojson").read_text())["features"]}
    absent = sorted(excluded - gard_codes)
    if absent:
        raise SystemExit(f"excluded 2014 communes missing from ADMIN EXPRESS: {absent}")

    dissolved = make_valid(unary_union(geometries))
    bodies = parts(dissolved)
    small = [geom for geom in bodies if square_km(geom) < 1]
    large = [geom for geom in bodies if square_km(geom) >= 1]
    if len(large) != 1:
        raise SystemExit(f"expected one body after dropping pieces under 1 km², got {len(large)}")
    simplified = make_valid(large[0].simplify(0.001, preserve_topology=True))
    geometry = mapping(simplified)
    geometry["coordinates"] = round_coords(geometry["coordinates"])
    simplified = make_valid(shape(geometry))
    if simplified.geom_type not in ("Polygon", "MultiPolygon") or simplified.is_empty:
        raise SystemExit(f"simplified geometry is {simplified.geom_type}")
    for group, expect in (("inside", True), ("outside", False)):
        for name, (lon, lat) in CHECKS[group].items():
            hit = simplified.covers(Point(lon, lat))
            if hit != expect:
                raise SystemExit(f"{name} ({lon}, {lat}) inside={hit}, want {expect}")

    provenance = {
        "legal_name": "Languedoc-Roussillon",
        "legal_url": LEGAL_URL,
        "legal_text": "Code rural, annexe à l'article D665-16, version in force since 2017-12-29.",
        "rename": "The basin council voted on 2026-11-30 to use Sud de France. The Code rural still says Languedoc-Roussillon; a replacing decree was not in force on 2026-12-10.",
        "geometry_source": "IGN ADMIN EXPRESS COG, commune",
        "geometry_service": f"{WFS}?TYPENAMES={WFS_TYPE}",
        "geometry_page": IGN_PAGE,
        "license": "Licence Ouverte 2.0",
        "accessed": "2026-12-10",
        "canton_source": "INSEE, Code officiel géographique au 1er janvier 2014, france2014.txt and canton2014.txt",
        "canton_urls": [INSEE_COMMUNES, INSEE_CANTONS],
        "canton_sha256": {name: SHA256[name] for name in ("france2014-txt.zip", "canton2014-txt.zip")},
        "movement_source": "INSEE v_mvt_commune_2026.csv, used to reject an excluded commune that later merged into a different code",
        "movement_url": INSEE_MOVES,
        "movement_sha256": SHA256["v_mvt_commune_2026.csv"],
        "excluded_cantons": EXCLUDED_CANTONS,
        "rhony_spelling": "The annex writes Rhony-Vidourle. INSEE 2014 writes Rhôny-Vidourle. The names match once accents are folded.",
        "nimes": "No 2014 canton is named exactly Nîmes. The six cantons Nîmes 1er Canton through Nîmes 6e Canton are intra-communal fractions of commune 30189 only, which is what the annex's Rhône column calls Nîmes ville. That one commune is excluded. La Vistrenque is a separate canton and is also excluded.",
        "nimes_cantons": resolved["nimes_cantons"],
        "excluded_gard_communes_2014": 111,
        "communes": counts,
        "fragments_under_1km2_removed": len(small),
        "simplify_degrees": 0.001,
        "coordinate_decimals": 4,
        "method": "Take every current ADMIN EXPRESS commune in Aude, Hérault and Pyrénées-Orientales. In Gard, drop the 111 communes that INSEE COG 2014 places in the annex's excluded cantons. Dissolve the rest, drop pieces under 1 km², simplify by 0.001 degree and round coordinates to 4 decimals.",
        "hole": "One hole remains, about 13 km² near 1.98°E, 42.47°N. It is Llívia, a Spanish municipality enclosed by Pyrénées-Orientales, so it is not a French commune and not part of the basin.",
        "not": "This is not an AOC boundary, a parcel map, or a producer holding. South West France is a different set of appellations.",
    }
    polygon_name = LABEL.replace("\n", " ")
    collection = {
        "type": "FeatureCollection",
        "provenance": provenance,
        "features": [
            {"type": "Feature", "properties": {"id": "lr-basin", "name": polygon_name, "max_display_zoom": 11.5}, "geometry": mapping(simplified)},
            # The style uses labelMinzoom 7. Keep the feature property in step so a rebuild does not put the long basin name back on the country view.
            {"type": "Feature", "properties": {"id": "lr-basin-label", "name": LABEL, "max_display_zoom": 9.5, "label_min_zoom": 7}, "geometry": {"type": "Point", "coordinates": [LABEL_POINT[0], LABEL_POINT[1]]}},
        ],
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"communes {counts}, fragments removed {len(small)}, {OUT.stat().st_size} bytes, {simplified.geom_type}")


if __name__ == "__main__":
    main()

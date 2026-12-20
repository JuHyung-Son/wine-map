# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""uv run scripts/build_australia.py (Wine Australia GIs and SARIG surface geology)."""
import json
from xml.etree import ElementTree
from urllib.parse import urlencode
from urllib.request import urlopen

import shapely as s
from shapely.geometry import mapping, shape
from shapely import set_precision
from build_great_southern import SERVICE, OUT, outline

GI = {
    "Barossa": ["Barossa Valley", "Eden Valley", "High Eden"],
    "Adelaide Hills": ["Lenswood", "Piccadilly Valley"],
    "McLaren Vale": [],
    "Margaret River": [],
    "Yarra Valley": [],
    "Tasmania": [],
    "Hunter": ["Pokolbin", "Broke Fordwich", "Upper Hunter Valley"],
}
LAYERS = {
    0: ("Subregion", ["High Eden", "Lenswood", "Piccadilly Valley", "Pokolbin",
                      "Broke Fordwich", "Upper Hunter Valley"]),
    1: ("Region", ["Barossa Valley", "Eden Valley", "Adelaide Hills", "Hunter",
                   "McLaren Vale", "Margaret River", "Yarra Valley", "Tasmania"]),
    2: ("Zone", ["Barossa"]),
}
COLORS = ["#e8ad66", "#68c9bd", "#ec94ac"]


def slug(name):
    return name.lower().replace(" ", "-")


def write(filename, features, attribution, source, modifications):
    data = dict(type="FeatureCollection", attribution=attribution, source=source,
                license="https://creativecommons.org/licenses/by/4.0/",
                modifications=modifications, features=features)
    (OUT / (filename + ".geojson")).write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def fetch_gis():
    records = {}
    for layer, (level, wanted) in LAYERS.items():
        query = urlencode(dict(where="GI_NAME IN (" + ", ".join(map(repr, wanted)) + ")",
                               outFields="GI_NAME,GI_URL", outSR=4326, f="geojson"))
        with urlopen(f"{SERVICE}/{layer}/query?{query}", timeout=90) as response:
            rows = json.load(response)["features"]
        for row in rows:
            # ArcGIS spells the registered name “Mclaren Vale”.
            if row["properties"]["GI_NAME"] == "Mclaren Vale":
                row["properties"]["GI_NAME"] = "McLaren Vale"
        if sorted(f["properties"]["GI_NAME"] for f in rows) != sorted(wanted):
            raise ValueError(f"Missing or duplicate {level}")
        for row in rows:
            p = row["properties"]
            records[p["GI_NAME"]] = (shape(row["geometry"]), level, p["GI_URL"])
    return records


def boundaries(records):
    areas = {name: r[0].boundary for name, r in records.items()}
    for parent, units in GI.items():
        features = []
        for i, name in enumerate([parent, *units]):
            area, level, url = records[name]
            if area.geom_type == "MultiPolygon":
                # Tasmania includes offshore islands. Preserve every component.
                polygon = s.orient_polygons(set_precision(s.coverage_simplify(area, 0.00035), 0.0000001))
                if (not polygon.is_valid or len(polygon.geoms) != len(area.geoms)
                        or area.symmetric_difference(polygon).area > area.area * 0.002):
                    raise ValueError(f"Simplification changed {name} excessively")
            else:
                polygon = outline(area, [line for other, line in areas.items() if other != name], 0.00004)
            props = dict(id=slug(name), name=name, kind=level, bbox=polygon.bounds,
                         source_type="official", source_url=url, license="CC BY 4.0")
            if name == parent:
                props["label"] = ""
            else:
                props.update(id=slug(parent) + "-" + slug(name), origin_id=slug(parent),
                             color=COLORS[i - 1])
                label = set_precision(polygon.centroid, 0.000001)
                if not polygon.contains(label):
                    label = set_precision(polygon.representative_point(), 0.000001)
                if not polygon.contains(label):
                    raise ValueError(name)
                features.append(dict(type="Feature", properties=props, geometry=mapping(label)))
            features.append(dict(type="Feature", properties=props, geometry=mapping(polygon)))
        for suffix, rows in [("", features[:1]), ("-subregions", features[1:])]:
            if not rows:
                continue
            changes = "Simplified in WGS84 for display."
            if units:
                changes += " Interior label points added."
            write(slug(parent) + suffix, rows, "Geographical Indications of Australia, © Wine Australia",
                  SERVICE, changes)


WFS = "https://sarigdata.pir.sa.gov.au/geoserver/wfs"


def fetch_geology(bbox):
    params = dict(service="WFS", version="1.1.0", request="GetFeature",
                  bbox=bbox + ",EPSG:4326",
                  srsName="EPSG:4326", maxFeatures=20000)
    query = urlencode(dict(params, typeName="gsmlp:GeologicUnitView", outputFormat="application/json"))
    with urlopen(f"{WFS}?{query}", timeout=300) as response:
        data = json.load(response)
    # The simple view omits scale. Check every UUID against the GeoSciML mapped feature.
    query = urlencode(dict(params, typeName="gsmlb:MappedFeature_GeologicUnit",
                           propertyName="gsmlb:resolutionRepresentativeFraction"))
    with urlopen(f"{WFS}?{query}", timeout=300) as response:
        check_scale(data, ElementTree.parse(response))
    return data


def check_scale(data, xml):
    ids = {f["id"].split(".")[-1] for f in data["features"]}
    mapped = {f.attrib["{http://www.opengis.net/gml}id"].split(".")[-1]
              for f in xml.findall(".//{*}MappedFeature")
              if f.findtext("{*}resolutionRepresentativeFraction") == "100000"}
    if ids != mapped or len(mapped) != data["numberMatched"]:
        raise ValueError("Expected matching SARIG 1:100,000 units")


def rock_group(name):
    if name in {"clastic sandstone", "sand"}:
        return "모래·사암"
    if name == "limestone":
        return "석회암"
    if name in {"acidic igneous rock", "basic igneous rock", "diorite", "doleritic rock",
                "granite", "monzogranite", "pegmatite"}:
        return "화성암"
    if name in {"amphibolite", "gneiss", "marble", "metamorphic rock", "orthogneiss",
                "paragneiss", "phyllite", "quartzite", "schist"}:
        return "변성암"
    if name in {"siltstone", "clastic mudstone", "shale"}:
        return "실트암·이암·셰일"
    return "기타 암석·퇴적물"


def geology(region, data):
    rows = data["features"]
    if not rows or len(rows) != data["numberMatched"]:
        raise ValueError("Incomplete SARIG response")
    mask = shape(json.loads((OUT / (slug(region) + ".geojson")).read_text())["features"][0]["geometry"])
    # Dissolve only matching lithologies. Keep mapped gaps rather than extrapolating.
    rocks = {}
    for row in rows:
        p = row["properties"]
        if p["source"] != "SA Geology":
            raise ValueError(p["source"])
        area = shape(row["geometry"]).intersection(mask)
        if area.area:
            rocks.setdefault(p["lithology"], []).append(area)
    # Node shared edges before simplification so adjacent colours do not overlap.
    names = sorted(rocks)
    units = [s.union_all(rocks[name], grid_size=0.00001) for name in names]
    faces = list(s.polygonize(s.get_parts(s.union_all(s.boundary(units)))).geoms)
    index = s.STRtree(units)
    groups = [[] for _ in units]
    for face, simple in zip(faces, s.coverage_simplify(faces, 0.00035, simplify_boundary=False)):
        matches = index.query(face.representative_point(), predicate="within")
        if len(matches) == 1:
            groups[matches[0]].append(simple)
    features = []
    for name, parts in zip(names, groups):
        area = s.intersection(mask, s.union_all(parts))
        area = s.orient_polygons(s.union_all([p for p in s.get_parts(area) if p.area]))
        if not area.is_valid or area.geom_type not in ("Polygon", "MultiPolygon"):
            raise ValueError(name)
        features.append(dict(type="Feature", properties=dict(name=name, group=rock_group(name)), geometry=mapping(area)))
    polygons = [shape(f["geometry"]) for f in features]
    covered = s.union_all(polygons)
    if (covered.difference(mask).area > 1e-10 or covered.area < mask.area * 0.99
            or sum(area.area for area in polygons) - covered.area > 1e-10):
        raise ValueError("Unexpected SARIG coverage or overlap")
    write(slug(region) + "-geology", features,
          "Geological Survey of South Australia · SARIG SA Geology 1:100,000; GI © Wine Australia",
          WFS, f"GeologicUnitView clipped to {region} GI, dissolved by lithology and simplified.")


if __name__ == "__main__":
    boundaries(fetch_gis())
    geology("Adelaide Hills", fetch_geology("138.578,-35.35,139.084,-34.687"))
    geology("McLaren Vale", fetch_geology("138.44,-35.35,138.692,-35.048"))

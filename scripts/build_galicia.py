# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/build_galicia.py path/to/galicia-v2.kml path/to/mapa-galicia-dos.geojson

Only the Rías Baixas DO outline comes from MAPA. Keep the KML subzones
independent of the DO outlines: they neither partition nor exactly fit them.
"""
import argparse
import json
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

from pyproj import Transformer
from shapely import orient_polygons, set_precision
from shapely.geometry import MultiPolygon, Point, Polygon, mapping, shape
from shapely.ops import transform

OUT = Path(__file__).resolve().parents[1] / "web/public/data"
KML = {"source": "Simone Popov and Ben Baranowski · Galicia V.2 (Between 2 Worlds)",
       "source_url": "https://b2w.wine", "source_type": "secondary", "license": "Used with permission"}
MAPA = {"source": "Ministerio de Agricultura, Pesca y Alimentación (MAPA) · CDZ_Vinos DO71, 2014",
        "source_url": "https://wmts.mapama.gob.es/sig-api/ogc/features/v1/collections/alimentacion:CDZ_Vinos",
        "source_type": "official", "license": "CC BY 4.0"}
COLORS = {"Rías Baixas": "#62c4ef", "Ribeira Sacra": "#ef9278", "Ribeiro": "#91ce81",
          "Valdeorras": "#d4a1ef", "Monterrei": "#f1c362"}
SUBZONES = {
    "Rías Baixas": {
        "Val do Salnés": "Rias Baixas Val do Salnes",
        "Condado do Tea": "Rias Baixas: Condado do Tea",
        "O Rosal": "Rias Baixas: O Rosal",
        "Ribeira do Ulla": "Rias Baixas: Ribeira do Ulla",
        "Soutomaior": "Rias Baixas:Soutomaior",
    },
    "Ribeira Sacra": {name: f"DO Ribeira Sacra - {name}" for name in
                      ("Ribeiras do Miño", "Amandi", "Ribeiras do Sil", "Chantada", "Quiroga-Bibei")},
}
# Use the local ETRS89 / UTM zone 29N grid for the 1 km² threshold.
UTM = Transformer.from_crs(4326, 25829, always_xy=True)


# Cartographic anchors inside the respective areas, staggered to separate
# parent names from clustered subzones. These are not vineyard locations.
LABELS = {
    "Rías Baixas": (-8.32, 42.86),
    "Ribeira do Ulla": (-8.52, 42.74),
    "Ribeiro": (-8.14, 42.44),
    "Valdeorras": (-6.98, 42.44),
    "Ribeira Sacra": (-7.53, 42.56),
    "Chantada": (-7.74, 42.67),
    "Ribeiras do Miño": (-7.59, 42.79),
    "Ribeiras do Sil": (-7.56, 42.36),
    "Amandi": (-7.48, 42.46),
    "Quiroga-Bibei": (-7.19, 42.24),
}


def slug(name):
    return unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower().replace(" ", "-")


def read_polygons(path):
    ns = {"": "http://www.opengis.net/kml/2.2"}

    def ring(boundary):
        raw = boundary.findtext("LinearRing/coordinates", namespaces=ns)
        return [tuple(map(float, pair.split(",")[:2])) for pair in raw.split()]

    result = {}
    wanted = {f"{name} DO" for name in COLORS if name != "Rías Baixas"}
    for zones in SUBZONES.values():
        wanted.update(zones.values())
    for mark in ET.parse(path).findall(".//Placemark", ns):
        name = mark.findtext("name", namespaces=ns)
        if name not in wanted or mark.find(".//Polygon", ns) is None:
            continue
        if name in result:
            raise ValueError(f"Duplicate polygon: {name}")
        result[name] = [Polygon(ring(p.find("outerBoundaryIs", ns)),
                                [ring(h) for h in p.findall("innerBoundaryIs", ns)])
                        for p in mark.findall(".//Polygon", ns)]
    if wanted != result.keys():
        raise ValueError(f"Missing polygons: {wanted - result.keys()}")
    return result


def features(name, parent, parts, source):
    kept, dropped = [], []
    for part in parts:
        if part.is_empty or not part.is_valid:
            raise ValueError(f"Invalid input polygon: {name}")
        km2 = transform(UTM.transform, part).area / 1_000_000
        if km2 < 1:
            dropped.append(km2)
        else:
            kept.append(part)
    print(f"{name}: {len(parts)} -> {len(kept)}, removed {len(dropped)} ({sum(dropped):.6f} km²)")
    if not kept:
        raise ValueError(f"No polygons above threshold: {name}")
    area = kept[0] if len(kept) == 1 else MultiPolygon(kept)
    area = orient_polygons(set_precision(area, 1e-6))
    point = Point(LABELS[name]) if name in LABELS else set_precision(area.representative_point(), 1e-6)
    if not area.is_valid or not area.contains(point):
        raise ValueError(f"Invalid output geometry: {name}")
    subzone = parent != name
    props = {"id": slug(parent + " " + name if subzone else name), "origin_id": slug(parent),
             "kind": "Subzona" if subzone else "do", "name": name, "approx": subzone,
             "color": "#ffdc96" if subzone else COLORS[name], "accessed": "2026-12-16", **source}
    for geom, label in [(area, ""), (point, name)]:
        data = props if subzone else {**props, "D_DO": name, "label": label}
        yield {"type": "Feature", "properties": data, "geometry": mapping(geom)}


def terroir_features(path):
    catalog = json.loads((OUT.parents[1] / "src/data/galicia-terroir.json").read_text())
    ids = {
        "Rio Avia": "avia", "Rio Arnoia": "arnoia", "Rio SIl": "sil", "Rio Bibei": "bibei",
        "Rio Miño": "mino", "Rio Tamega": "tamega", "Rio Umia": "umia",
        "Porto de O Grove View": "o-grove", "Martin Codax Pergolas": "parral",
        "Pazo de Senorans Horreo": "horreo", "Castro de Barona View": "barona",
        "Cathedral de Santiago de Compostela View": "santiago", "Pena de Trevinca View": "trevinca",
        "Cabeza de Manzaneda": "manzaneda", "Pico Maluro": "maluro",
    }
    ns = {"": "http://www.opengis.net/kml/2.2"}
    found = set()
    for parent in ET.parse(path).findall(".//Folder", ns):
        folder = {"Terroir": "Rivers", "Explore": "Views"}.get(parent.findtext("name", namespaces=ns))
        if not folder:
            continue
        for mark in parent.findall(f"Folder[name='{folder}']/Placemark", ns):
            has_text = bool((mark.findtext("description", namespaces=ns) or "").strip())
            if folder == "Views" and not has_text:
                continue
            geom = "Point" if folder == "Views" else "LineString"
            key = "galicia-" + ids[mark.findtext("name", namespaces=ns)]
            place = catalog["places"][key]
            if key in found or has_text != ("note" in place):
                raise ValueError(f"Duplicate or unexpected note: {key}")
            found.add(key)
            raw = mark.findtext(f"{geom}/coordinates", namespaces=ns)
            coords = [[round(float(n), 6) for n in pair.split(",")[:2]] for pair in raw.split()]
            if not all(-9.7 < x < -6.4 and 41.5 < y < 43.5 for x, y in coords):
                raise ValueError(f"Invalid coordinates: {key}")
            props = {"id": key, "name": place["name"], **KML, "accessed": catalog["accessed"]}
            yield {"type": "Feature", "properties": props,
                   "geometry": {"type": geom, "coordinates": coords[0] if geom == "Point" else coords}}
    if found != catalog["places"].keys():
        raise ValueError(f"Missing features: {catalog['places'].keys() - found}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kml", type=Path)
    parser.add_argument("mapa", type=Path)
    args = parser.parse_args()
    kml = read_polygons(args.kml)
    rias, = [shape(f["geometry"]) for f in json.loads(args.mapa.read_text())["features"]
             if f["properties"]["cal_ds_codigo"] == "DO71" and f["properties"]["zon_ds_nombre"] == "Rías Baixas"]
    origins, units = [], []
    for name in COLORS:
        if name == "Rías Baixas":
            origins.extend(features(name, name, rias.geoms, MAPA))
        else:
            origins.extend(features(name, name, kml[name + " DO"], KML))
        for unit, key in SUBZONES.get(name, {}).items():
            units.extend(features(unit, name, kml[key], KML))
    for key, rows in [("boundary", origins), ("subzones", units), ("terroir", list(terroir_features(args.kml)))]:
        collection = {"type": "FeatureCollection", "features": rows}
        (OUT / f"galicia-{key}.geojson").write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()

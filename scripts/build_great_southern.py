# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Rebuild the GI outlines and labels with uv run scripts/build_great_southern.py."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import dwithin, orient_polygons, points, set_precision
from shapely.geometry import Polygon, mapping, shape

OUT = Path(__file__).resolve().parents[1] / "web/public/data"
SERVICE = ("https://services6.arcgis.com/s8j6JbJJCqmhNgh7/ArcGIS/rest/services/"
           "Wine_Geographical_Indications_Australia/FeatureServer")
COLORS = {
    "Albany": "#e8ad66",
    "Denmark": "#68c9bd",
    "Frankland River": "#c2d580",
    "Mount Barker": "#ec94ac",
    "Porongurup": "#b9a5ee",
}
TOLERANCE = 0.0001  # degrees


def outline(area, neighbors, tolerance=TOLERANCE):
    if not isinstance(area, Polygon) or area.interiors or not area.is_valid:
        raise ValueError("Unexpected Wine Australia GI polygon")
    # Denmark and Albany have a small overlap in the source. Keep every
    # vertex near a neighboring GI rather than inventing a common border.
    coords = list(area.exterior.coords)
    keep = set(area.simplify(tolerance).exterior.coords)
    vertices = points(coords)
    for neighbor in neighbors:
        if neighbor is not area and area.distance(neighbor) < 2 * TOLERANCE:
            near = dwithin(vertices, neighbor, 2 * TOLERANCE)
            keep.update(p for p, close in zip(coords, near) if close)
    polygon = Polygon([p for p in coords if p in keep])
    polygon = orient_polygons(set_precision(polygon, 0.000001))
    if not polygon.is_valid or area.symmetric_difference(polygon).area > area.area * 0.002:
        raise ValueError("Simplification changed the GI excessively")
    return polygon


def build(layer, names, filename):
    url = f"{SERVICE}/{layer}"
    where = ", ".join(f"'{name}'" for name in names)
    query = urlencode({"where": f"GI_NAME IN ({where})", "outFields": "GI_NAME,GI_URL",
                       "outSR": 4326, "f": "geojson"})
    with urlopen(f"{url}/query?{query}", timeout=60) as response:
        rows = json.load(response)["features"]
    records = {row["properties"]["GI_NAME"]: row for row in rows}
    if len(rows) != len(names) or records.keys() != set(names):
        raise ValueError("Missing or duplicate Wine Australia GI")
    areas = {name: shape(row["geometry"]) for name, row in records.items()}
    features = []
    for name in names:
        polygon = outline(areas[name], areas.values())
        slug = name.lower().replace(" ", "-")
        props = {
            "id": slug, "name": name, "kind": "GI", "bbox": polygon.bounds,
            "source_type": "official", "source_url": records[name]["properties"]["GI_URL"],
            "license": "CC BY 4.0",
        }
        if layer == 0:
            props.update(id=f"great-southern-{slug}", origin_id="great-southern",
                         color=COLORS[name], story_url=f"https://singlefilewines.com/pages/{slug}")
            label = set_precision(polygon.centroid, 0.000001)
            if not polygon.contains(label):
                raise ValueError(f"Label outside {name}")
            features.append({"type": "Feature", "properties": props, "geometry": mapping(label)})
        else:
            props["label"] = ""
        features.append({"type": "Feature", "properties": props, "geometry": mapping(polygon)})

    data = {
        "type": "FeatureCollection",
        "attribution": "Geographical Indications of Australia, © Wine Australia",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "source": url,
        "modifications": "Simplified in WGS84 for display. Label points derived from centroids.",
        "features": features,
    }
    (OUT / filename).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    build(1, ["Great Southern"], "great-southern.geojson")
    build(0, list(COLORS), "great-southern-subregions.geojson")

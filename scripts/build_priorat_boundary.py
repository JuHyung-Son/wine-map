"""Build web/public/data/priorat-boundary.geojson from MAPA CDZ_Vinos DO70.

Same collection as the Rioja DOCa ring (scripts/collect_rioja.py). The OGC
feature response is GeoJSON in longitude, latitude (WGS 84, EPSG:4326). The
file follows RFC 7946 and has no crs member, like rioja-boundary.geojson.

The polygon is simplified at 0.0001 degrees with topology kept, then rounded
to 5 decimals, matching the Rioja zone builder. That tolerance is about 8 m,
under one pixel at zoom 12. The name point is the existing overview anchor.

This is the March 2014 delimitation. The April 2026 pliego describes a smaller
area. The polygon is stored as MAPA published it and is not clipped.

Run: python3 scripts/build_priorat_boundary.py
"""
import json
import urllib.request
from pathlib import Path

import numpy as np
from shapely import hausdorff_distance, set_precision, transform
from shapely.geometry import mapping, shape
from pyproj import Transformer

COLLECTION = "https://wmts.mapama.gob.es/sig-api/ogc/features/v1/collections/alimentacion:CDZ_Vinos"
LICENSE_PAGE = "https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"
ATTRIBUTION = "Boundary: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014 revision"
NOTE = "2014 delimitation. The 2026 rules define a smaller area."
OUT = Path("web/public/data/priorat-boundary.geojson")
# Same tolerance the Rioja zone polygons use.
TOLERANCE = 0.0001

def fetch():
    query = "items?f=application/geo%2Bjson&limit=5&filter-lang=cql2-text&filter=" + urllib.request.quote("cal_ds_codigo = 'DO70'")
    req = urllib.request.Request(f"{COLLECTION}/{query}", headers={"user-agent": "winegis-data-collect", "Accept": "application/geo+json"})
    with urllib.request.urlopen(req, timeout=120) as response:
        data = json.loads(response.read().decode())
    features = [f for f in data["features"] if f["properties"].get("cal_ds_codigo") == "DO70"]
    if len(features) != 1:
        raise SystemExit(f"expected one DO70 feature, got {len(features)}")
    feature = features[0]
    if feature["properties"].get("cal_ds_nombre") != "D.O.Priorato":
        raise SystemExit(f"unexpected name {feature['properties'].get('cal_ds_nombre')}")
    return feature

def main():
    raw = shape(fetch()["geometry"])
    if raw.geom_type != "Polygon" or not raw.is_valid:
        raise SystemExit("DO70 geometry is not a valid polygon")
    simplified = set_precision(raw.simplify(TOLERANCE, preserve_topology=True), 1e-5)
    if simplified.geom_type != "Polygon" or not simplified.is_valid or simplified.is_empty:
        raise SystemExit("simplified DO70 geometry is not a valid polygon")
    projector = Transformer.from_crs("EPSG:4326", "EPSG:25831", always_xy=True)
    def to_m(coords):
        x, y = projector.transform(coords[:, 0], coords[:, 1])
        return np.column_stack([x, y])
    area0 = transform(raw, to_m).area
    area1 = transform(simplified, to_m).area
    if abs(area1 - area0) / area0 > 0.002:
        raise SystemExit(f"area changed by more than 0.2%: {area0:.0f} -> {area1:.0f}")
    drift_m = hausdorff_distance(raw, simplified) * 111320 * 0.755
    if drift_m > 15:
        raise SystemExit(f"simplification moved the line by {drift_m:.1f} m")
    # The overview name stays at the same anchor, inside the ring.
    anchor = shape({"type": "Point", "coordinates": [0.815, 41.21]})
    if not simplified.contains(anchor):
        raise SystemExit("Priorat name point is outside the boundary")
    polygon = {
        "type": "Feature",
        "properties": {
            "id": "priorat-do",
            "D_DO": "D.O.Priorato",
            "label": "",
            "kind": "do",
            "cal_ds_codigo": "DO70",
            "revision": "2014",
            "license": "CC BY 4.0",
            "source": ATTRIBUTION,
            "note": NOTE,
        },
        "geometry": mapping(simplified),
    }
    point = {
        "type": "Feature",
        "properties": {"id": "priorat", "label": "Priorat", "D_DO": "Priorat"},
        "geometry": {"type": "Point", "coordinates": [0.815, 41.21]},
    }
    body = json.dumps({"type": "FeatureCollection", "features": [polygon, point]}, ensure_ascii=False, separators=(",", ":")) + "\n"
    OUT.write_text(body)
    print(json.dumps({
        "file": str(OUT),
        "bytes": OUT.stat().st_size,
        "vertices": len(simplified.exterior.coords),
        "raw_vertices": len(raw.exterior.coords),
        "area_km2": round(area1 / 1e6, 2),
        "hausdorff_m": round(drift_m, 1),
        "bounds": [round(v, 5) for v in simplified.bounds],
        "source": ATTRIBUTION,
        "license_page": LICENSE_PAGE,
    }, ensure_ascii=False))

if __name__ == "__main__":
    main()

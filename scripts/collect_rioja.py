"""Download the official Rioja sources into .data/raw/rioja (git-excluded).

- MAPA "Zonas de Calidad Diferenciada: Vinos" (OGC API Features, CC BY 4.0): the DOCa Rioja polygon.
- IGN España administrative units (OGC API Features, CC BY 4.0): municipalities around the DOCa.
- Consejo Regulador DOCa Rioja pliego de condiciones (AM13, 2025-11): the municipal list per zone.
"""
import json
import urllib.request
from pathlib import Path

RAW = Path(".data/raw/rioja")
MAPA = "https://wmts.mapama.gob.es/sig-api/ogc/features/v1/collections/alimentacion:CDZ_Vinos/items?f=application/geo%2Bjson&limit=200"
IGN = "https://api-features.ign.es/collections/administrativeunit/items?f=json&limit=500&offset={off}&bbox=-3.19,41.86,-1.62,42.80"
PLIEGO = "https://riojawine.com/wp-content/uploads/2025/11/pliego-de-condiciones-am13.pdf"


def get(url):
    req = urllib.request.Request(url, headers={"user-agent": "winegis-data-collect"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


RAW.mkdir(parents=True, exist_ok=True)
wines = json.loads(get(MAPA))
rioja = [f for f in wines["features"] if f["properties"]["cal_ds_codigo"] == "DO23"]
assert len(rioja) == 1 and rioja[0]["properties"]["zon_ds_nombre"] == "Rioja"
(RAW / "mapa-rioja-doca.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": rioja}, ensure_ascii=False))

units, off = [], 0
while True:
    page = json.loads(get(IGN.format(off=off)))
    units += page["features"]
    off += len(page["features"])
    if not page["features"] or off >= page.get("numberMatched", 0):
        break
munis = [f for f in units if f["properties"].get("nationallevelname") == "Municipio"]
(RAW / "ign-municipios-bbox.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": munis}, ensure_ascii=False))
(RAW / "pliego-am13.pdf").write_bytes(get(PLIEGO))
print(f"DOCa polygon 1, municipalities {len(munis)}, pliego saved")

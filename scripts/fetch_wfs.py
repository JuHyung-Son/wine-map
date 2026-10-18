"""IGN Géoplateforme WFS 레이어를 bbox로 받아 GeoJSON 하나로 저장 (의존성 없음).

사용: python3 fetch_wfs.py <typename> <out.geojson> [minlat,minlon,maxlat,maxlon]
"""
import json
import sys
import time
import urllib.parse
import urllib.request

BASE = "https://data.geopf.fr/wfs/ows"
PAGE = 5000


def fetch(typename, bbox):
    feats, start = [], 0
    while True:
        q = urllib.parse.urlencode({
            "SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature",
            "TYPENAMES": typename, "OUTPUTFORMAT": "application/json",
            "SRSNAME": "EPSG:4326", "BBOX": bbox + ",urn:ogc:def:crs:EPSG::4326",
            "COUNT": PAGE, "STARTINDEX": start, "SORTBY": "cleabs",
        })
        with urllib.request.urlopen(f"{BASE}?{q}", timeout=120) as r:
            page = json.load(r)["features"]
        feats += page
        print(typename, len(feats), file=sys.stderr)
        if len(page) < PAGE:
            return feats
        start += PAGE
        time.sleep(.25)


if __name__ == "__main__":
    name, out = sys.argv[1], sys.argv[2]
    bbox = sys.argv[3] if len(sys.argv) > 3 else "46.1,3.3,48.1,5.3"
    fc = {"type": "FeatureCollection", "features": fetch(name, bbox)}
    with open(out, "w") as f:
        json.dump(fc, f)

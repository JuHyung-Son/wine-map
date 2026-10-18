#!/usr/bin/env python3
"""Pre-fill the server's IGN tile cache for the vineyard areas.

Runs ON the server (it ships in the release as tools/warm_ign.py) and asks
the local relay for every satellite and Plan IGN tile covering the drawn
Burgundy climats (village and up, zoom 10-16), the Bordeaux appellations
(zoom 10-14) and the classified châteaux (zoom 10-16).
The relay stores each tile on disk, so later visitors get it from the cache.

Slow on purpose: one request at a time, at most RATE per second, to respect
the Géoplateforme terms ("ne pas perturber le service"). Already cached tiles
come back from disk and cost IGN nothing.

    python3 warm_ign.py [--data DIR] [--base URL] [--rate N] [--zmax Z] [--dry-run]
"""
import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.request

LAYERS = [
    ("wmts/ORTHOIMAGERY.ORTHOPHOTOS", "jpg"),  # satellite, the default basemap
    ("tms/PLAN.IGN", "pbf"),  # Plan IGN vector tiles (also the 3D buildings)
]


def tile_x(lon, z):
    return int((lon + 180) / 360 * 2**z)


def tile_y(lat, z):
    r = math.radians(lat)
    return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2**z)


def areas(data):
    """(bbox, max zoom): Burgundy climats to zmax; Bordeaux appellations are
    tens of km wide, so only to BX_ZMAX, plus each château's surroundings."""
    with open(f"{data}/climats.json") as f:
        for e in json.load(f)["entries"]:
            if e.get("drawn") and e["grade"] != "regional":
                yield e["bbox"], 99
    try:
        with open(f"{data}/bordeaux.json") as f:
            bx = json.load(f)
    except FileNotFoundError:
        return
    for e in bx["entries"]:
        yield e["bbox"], BX_ZMAX
    for c in bx["chateaux"]:
        if c.get("lonlat"):
            lon, lat = c["lonlat"]
            yield [lon - 0.004, lat - 0.003, lon + 0.004, lat + 0.003], 99


BX_ZMAX = 14


def tiles(data, zmin, zmax):
    bbs = list(areas(data))
    for z in range(zmin, zmax + 1):
        seen = set()
        for (w, s, e, n), zcap in bbs:
            if z > zcap:
                continue
            for x in range(tile_x(w, z), tile_x(e, z) + 1):
                for y in range(tile_y(n, z), tile_y(s, z) + 1):
                    seen.add((x, y))
        for x, y in sorted(seen):
            yield z, x, y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="/srv/winemap/data/current")
    ap.add_argument("--base", default="http://127.0.0.1:8090/ign")
    ap.add_argument("--rate", type=float, default=5.0, help="requests per second")
    ap.add_argument("--zmin", type=int, default=10)
    ap.add_argument("--zmax", type=int, default=16)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    todo = [(layer, ext, z, x, y) for z, x, y in tiles(a.data, a.zmin, a.zmax) for layer, ext in LAYERS]
    print(f"{len(todo)} tiles, zoom {a.zmin}-{a.zmax}, {a.rate}/s", flush=True)
    if a.dry_run:
        return 0
    counts = {}
    gap = 1 / a.rate
    start = time.time()
    for i, (layer, ext, z, x, y) in enumerate(todo, 1):
        t0 = time.time()
        url = f"{a.base}/{layer}/{z}/{x}/{y}.{ext}"
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                r.read()
                key = r.headers.get("X-Cache") or str(r.status)
        except urllib.error.HTTPError as e:
            key = str(e.code)  # 204/404: no tile there (sea, outside coverage)
        except Exception as e:  # network trouble: note it and go on
            key = type(e).__name__
        counts[key] = counts.get(key, 0) + 1
        if i % 500 == 0 or i == len(todo):
            print(f"{i}/{len(todo)} {round(time.time() - start)}s {counts}", flush=True)
        # only fetches from IGN need pacing; disk hits are free
        if key != "hit":
            time.sleep(max(0, gap - (time.time() - t0)))
    return 0


if __name__ == "__main__":
    sys.exit(main())

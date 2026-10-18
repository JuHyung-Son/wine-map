#!/usr/bin/env python3
# /// script
# requires-python = ">=3.12"
# dependencies = ["laspy[lazrs]==2.7.0", "numpy==2.5.4", "pyproj==3.8.0", "pillow==13.0.0"]
# ///
"""Build a small classified LiDAR canopy pilot, never a tree/ownership inventory.

uv run deploy/build-canopy.py --metadata metadata.json --points tile.copc.laz
    --ground tile-mnt.tif --output web/src/data/canopy-vosne.json
Inputs are the IGN metadata feature and its url_npl/url_mnt downloads.
"""
import argparse
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np
from PIL import Image
from pyproj import Transformer

CELL = 5
N = 200


def canopy_mask(count, vegetation, buildings, height):
    # Tall vegetation only; exclude buildings and sparse / mixed cells.
    return (vegetation >= 5) & (vegetation >= count * .5) & (buildings == 0) & np.isfinite(height) & (height >= 3) & (height <= 45)


def build(args):
    meta = json.loads(args.metadata.read_text())["features"]
    if len(meta) != 1:
        raise ValueError("Expected exactly one 1 km IGN tile")
    props = meta[0]["properties"]
    if props["systeme_planimetrique"] != "LAMB93":
        raise ValueError("Expected Lambert-93")
    xkm, ykm = map(int, props["coordonnees_nw"].split("-"))
    x0, y0 = xkm * 1000, ykm * 1000 - 1000
    total = np.zeros(N*N, dtype=np.int32)
    veg = total.copy()
    buildings = total.copy()
    top = np.full(N*N, -np.inf)
    with laspy.open(args.points) as reader:
        if reader.header.parse_crs().to_epsg() != 2154:
            raise ValueError("Point cloud CRS must be EPSG:2154")
        for pts in reader.chunk_iterator(1_000_000):
            col = np.floor((np.asarray(pts.x)-x0)/CELL).astype(int)
            row = np.floor((np.asarray(pts.y)-y0)/CELL).astype(int)
            ok = (col >= 0) & (col < N) & (row >= 0) & (row < N) & (np.asarray(pts.withheld) == 0)
            ix = row[ok]*N + col[ok]
            cls = np.asarray(pts.classification)[ok]
            z = np.asarray(pts.z)[ok]
            np.add.at(total, ix[np.isin(cls, [3,4,5,6])], 1)
            np.add.at(veg, ix[cls == 5], 1)
            np.add.at(buildings, ix[cls == 6], 1)
            np.maximum.at(top, ix[cls == 5], z[cls == 5])
    row, col = np.divmod(np.arange(N*N), N)
    x, y = x0 + (col+.5)*CELL, y0 + (row+.5)*CELL
    with Image.open(args.ground) as im:
        sx, sy, _ = im.tag_v2[33550]
        _, _, _, west, north, _ = im.tag_v2[33922]
        rr, cc = np.floor((north-y)/sy).astype(int), np.floor((x-west)/sx).astype(int)
        grid = np.asarray(im)
        if np.any(rr < 0) or np.any(cc < 0) or np.any(rr >= grid.shape[0]) or np.any(cc >= grid.shape[1]):
            raise ValueError("Ground raster does not cover the point tile")
        ground = grid[rr,cc]
    height = top - ground
    valid = canopy_mask(total, veg, buildings, height) & (ground > -1000)
    lon, lat = Transformer.from_crs(2154,4326,always_xy=True).transform(x,y)
    samples = [[int(i),round(float(lon[i]),7),round(float(lat[i]),7),round(float(height[i]),2)] for i in np.flatnonzero(valid)]
    corners = [Transformer.from_crs(2154,4326,always_xy=True).transform(a,b) for a,b in [(x0,y0),(x0+1000,y0),(x0,y0+1000),(x0+1000,y0+1000)]]
    data = dict(version=1,gridSize=N,cellMeters=CELL,bounds=[min(c[0] for c in corners),min(c[1] for c in corners),max(c[0] for c in corners),max(c[1] for c in corners)],samples=samples,
        provenance=dict(publisher="IGN",license="Licence Ouverte 2.0",acquired=props["date_debut_acquisition"],edition=props["date_edition"],tile=props["coordonnees_nw"],points=props["url_npl"],ground=props["url_mnt"],classification=5,
          method="5 m tall-vegetation cells, maximum classified return minus MNT; >=5 returns, >=50% vegetation, no building returns, 3–45 m. Simplified canopy surface, not individual trees. Ground display follows existing terrain; no terrain analysis changes.",
          points_sha256=hashlib.file_digest(args.points.open("rb"),"sha256").hexdigest(),ground_sha256=hashlib.file_digest(args.ground.open("rb"),"sha256").hexdigest()))
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n")
    print(json.dumps({"samples":len(samples),"bytes":args.output.stat().st_size,"bounds":data["bounds"],"height_range":([float(height[valid].min()),float(height[valid].max())] if samples else None)}))


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for name in ["metadata","points","ground","output"]:
        p.add_argument("--"+name,type=Path)
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test:
        assert canopy_mask(np.array([10]*6),np.array([8,8,2,8,8,8]),np.array([0,1,0,0,0,0]),np.array([12,12,12,2,46,np.nan])).tolist()==[True,False,False,False,False,False]
        print("canopy selection self-test passed")
    else:
        if any(getattr(a,k) is None for k in ["metadata","points","ground","output"]):p.error("all four input/output paths required")
        build(a)

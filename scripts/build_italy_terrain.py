# /// script
# requires-python = ">=3.12"
# dependencies = ["rasterio==1.5.2", "numpy==2.5.4", "pillow==13.0.0", "mercantile==1.2.1"]
# ///
"""Tile the four collected TINITALY 1.1 10 m rasters, without downloading data.
uv run scripts/build_italy_terrain.py
Only complete tiles are published. Partial/NoData tiles retain the separate
Mapzen context source at runtime; missing elevations are never changed to zero.
"""
import contextlib
import hashlib
import json
from pathlib import Path

import mercantile
import numpy as np
from PIL import Image
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_bounds
from rasterio.vrt import WarpedVRT
from build_ava_terrain import encode

RAW = Path('.data/raw/italy/collection/terrain')
OUT = Path('.data/build/italy-terrain')


def tile_grid(sources, tile):
    # A one-pixel guard excludes raster edges/holes from the published tile.
    # Work in floating-point metres, not the French DEM's int16 decimetres.
    b = mercantile.xy_bounds(tile)
    pixel = (b.right-b.left)/256
    transform = from_bounds(b.left-pixel, b.bottom-pixel, b.right+pixel, b.top+pixel, 258, 258)
    data = np.full((258, 258), np.nan, dtype='float32')
    for src in sources:
        with WarpedVRT(src, crs='EPSG:3857', transform=transform, width=258, height=258,
                       nodata=np.nan, resampling=Resampling.bilinear) as vrt:
            part = vrt.read(1)
        valid = np.isfinite(part)
        data[valid] = part[valid]
    if not np.isfinite(data).all():
        return None
    return data[1:-1, 1:-1]


def build():
    records = json.loads((RAW/'coverage-manifest.json').read_text())['records']
    assert {r['region'] for r in records} == {'barolo','barbaresco','chianti-classico','etna'}
    inputs = []
    candidates = {}
    for r in records:
        path = RAW/'coverage'/Path(r['file']).name
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        assert digest == r['sha256'], f'Source changed: {path}'
        assert r['license'] == 'CC-BY-4.0'
        inputs.append(path)
        for z in range(10,15):
            for t in mercantile.tiles(*r['requested_geographic_box'], z):
                candidates.setdefault(t, set()).add(r['region'])
    report = {'source':'TINITALY 1.1 (2023), INGV', 'native_resolution_m':10,
              'citation':'Tarquini S., I. Isola, M. Favalli, A. Battistini, G. Dotta (2023). TINITALY, a digital elevation model of Italy with a 10 meters cell size (Version 1.1). INGV. https://doi.org/10.13127/tinitaly/1.1',
              'license':'CC-BY-4.0', 'source_url':'https://tinitaly.pi.ingv.it/Download_Area1_1.html',
              'minzoom':10,'maxzoom':14,'tile_size':256,'encoding':'terrarium',
              'vertical_datum':None,
              'processing':'EPSG:32632 to EPSG:3857, bilinear resampling, Terrarium encoding. Complete tiles with a one-pixel valid guard only. Other tiles use separate Mapzen context, never zero-fill.',
              'inputs':[{k:r[k] for k in ('region','sha256','url','requested_geographic_box')} for r in records],
              'regions':{r['region']:{'tiles':0,'skipped_incomplete':0} for r in records}, 'tiles':0,'bytes':0}
    OUT.mkdir(parents=True, exist_ok=True)
    # Refuse silently mixing outputs from a different source or algorithm.
    version = hashlib.sha256(json.dumps({'inputs':report['inputs'],'algorithm':1},sort_keys=True).encode()).hexdigest()
    marker = OUT/'version.txt'
    if marker.exists() and marker.read_text().strip()!=version:
        raise ValueError('Source changed: use a fresh italy-terrain output directory')
    marker.write_text(version+'\n')
    with contextlib.ExitStack() as stack:
        sources = [stack.enter_context(rasterio.open(p)) for p in inputs]
        for src in sources:
            assert src.crs.to_epsg()==32632 and src.res==(10,10) and src.nodata==-9999
        by_region = dict(zip([r['region'] for r in records],sources))
        for i,(tile,regions) in enumerate(sorted(candidates.items(),key=lambda v:(v[0].z,v[0].x,v[0].y))):
            path = OUT/str(tile.z)/str(tile.x)/f'{tile.y}.png'
            # Re-read on every build: the source hash is checked, not guessed from file size.
            grid = tile_grid([by_region[r['region']] for r in records if r['region'] in regions],tile)
            if grid is None:
                path.unlink(missing_ok=True)
                for r in regions: report['regions'][r]['skipped_incomplete']+=1
                continue
            path.parent.mkdir(parents=True,exist_ok=True)
            part = path.with_suffix('.png.part')
            Image.fromarray(encode(grid)).save(part,format='PNG')
            part.replace(path)
            report['tiles']+=1; report['bytes']+=path.stat().st_size
            for r in regions: report['regions'][r]['tiles']+=1
            if i%100==0: print('processed',i,'/',len(candidates),flush=True)
    assert all(r['tiles']>0 for r in report['regions'].values())
    (OUT/'manifest.json').write_text(json.dumps(report,indent=2)+'\n')
    Path('docs/italy-terrain-import-report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))


if __name__=='__main__': build()

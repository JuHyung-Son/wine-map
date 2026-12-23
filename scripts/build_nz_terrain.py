# /// script
# requires-python = ">=3.12"
# dependencies = ["rasterio==1.5.2", "numpy==2.5.4", "scipy==1.18.1", "pillow==13.0.0", "mercantile==1.2.1", "pmtiles==3.5.0"]
# ///
"""Build New Zealand 3D terrain archives from LINZ open elevation data (CC BY 4.0).

uv run scripts/build_nz_terrain.py [region ...]
LiDAR 1 m DEM where it exists, national contour-interpolated 8 m DEM elsewhere. Only the
8 m or 16 m level of each 1:50,000 sheet is read over HTTP, never a whole 1 m sheet.
Sheets and tiles are cached under .data, so an interrupted run resumes.
Outputs .data/build/<region>-terrain.pmtiles. Uploads nothing.
"""
import argparse
import concurrent.futures
import io
import json
import math
import os
from pathlib import Path
import urllib.request

import mercantile
import numpy as np
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
import rasterio
from rasterio.transform import from_origin, from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from scipy.ndimage import distance_transform_edt

BUCKET = 'https://nz-elevation.s3-ap-southeast-2.amazonaws.com/new-zealand/'
SOURCES = {'lidar': ('new-zealand/dem_1m/2193', 1), 'contour': ('new-zealand-contour/dem_8m/2193', 8)}
SHEETS = Path('.data/raw/nz-dem')
TILES = Path('.data/nz-terrarium')
OUT = Path('.data/build')
# [west, south, east, north] and the highest zoom.
REGIONS = {
    'marlborough': ((172.6, -42.4, 174.5, -40.9), 12),
    'central-otago': ((168.2, -46.0, 170.3, -44.3), 12),
    'hawkes-bay': ((175.9, -40.6, 178.1, -38.7), 12),
    'new-zealand': ((166.2, -47.4, 178.9, -34.2), 11),
}
MINZOOM, SIZE = 5, 512
WIDTH, HEIGHT = 24000, 36000  # metres of one Topo50 sheet
ROWS = [a + b for a in 'ABC' for b in 'ABCDEFGHJKLMNPQRSTUVWXYZ']
# Cell sizes that divide a sheet exactly. A tile reads the coarsest one still finer than its pixels.
LEVELS = (8, 16, 32, 96, 240, 480)
FEATHER = 200  # metres over which LiDAR fades to the contour DEM


def sheet_origin(name):
    """Top left corner of a Topo50 sheet in EPSG:2193."""
    return 1660000 + (int(name[2:]) - 28) * WIDTH, 5478000 - (ROWS.index(name[:2]) - ROWS.index('BP')) * HEIGHT


def select_sheets(names, box):
    """Sheets that overlap an EPSG:2193 [west, south, east, north] box."""
    found = []
    for name in sorted(names):
        left, top = sheet_origin(name)
        if left < box[2] and left + WIDTH > box[0] and top - HEIGHT < box[3] and top > box[1]:
            found.append(name)
    return found


def level_for(pixel):
    """Coarsest level not coarser than the ground size of a tile pixel, or the finest."""
    return max([level for level in LEVELS if level <= pixel], default=LEVELS[0])


def quantise(data, z):
    step = 1 if z <= 10 else .5 if z == 11 else .25
    return np.round(data / step) * step


def encode(data):
    value = np.round((np.asarray(data, dtype='float64') + 32768) * 256).astype('int64')
    if np.any(value < 0) or np.any(value > 16777215):
        raise ValueError('Elevation outside Terrarium range')
    return np.stack([(value >> 16) & 255, (value >> 8) & 255, value & 255], axis=-1).astype('uint8')


def decode(rgb):
    rgb = np.asarray(rgb, dtype='float64')
    return rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768


def merge(lidar, contour, cell, feather=FEATHER):
    """LiDAR first, contour DEM in its gaps, fading only beside pixels the contour DEM fills."""
    filled = np.isnan(lidar) & np.isfinite(contour)
    out = np.where(np.isnan(lidar), contour, lidar)
    both = np.isfinite(lidar) & np.isfinite(contour)
    if feather and filled.any() and both.any():
        weight = np.clip(distance_transform_edt(~filled) * cell / feather, 0, 1)
        out[both] = (lidar * weight + contour * (1 - weight))[both]
    return out.astype('float32')


def block_mean(data, factor):
    h, w = data.shape
    blocks = data.reshape(h // factor, factor, w // factor, factor)
    count = np.isfinite(blocks).sum(axis=(1, 3))
    total = np.nansum(blocks, axis=(1, 3), dtype='float64')
    return np.where(count > 0, total / np.maximum(count, 1), np.nan).astype('float32')


def window(kind, level, box):
    """Mosaic of cached sheets, NaN outside them. Returns the grid and its top left corner."""
    # On the lattice of the sheets: their corners are not whole multiples of the coarser levels.
    x0, y0 = sheet_origin('BP28')
    left, top = x0 + math.floor((box[0] - x0) / level) * level, y0 + math.ceil((box[3] - y0) / level) * level
    w, h = math.ceil((box[2] - left) / level), math.ceil((top - box[1]) / level)
    grid = np.full((h, w), np.nan, dtype='float32')
    folder = SHEETS / kind / str(level)
    names = [p.stem for p in folder.glob('*.npy')]
    for name in select_sheets(names, (left, top - h * level, left + w * level, top)):
        x, y = sheet_origin(name)
        col, row = (x - left) // level, (top - y) // level
        part = np.load(folder / f'{name}.npy', mmap_mode='r')
        r0, r1 = max(row, 0), min(row + part.shape[0], h)
        c0, c1 = max(col, 0), min(col + part.shape[1], w)
        grid[r0:r1, c0:c1] = part[r0 - row:r1 - row, c0 - col:c1 - col]
    return grid, (left, top)


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(f'.{os.getpid()}.part')
    with open(part, 'wb') as f:
        np.save(f, data)
    part.replace(path)


def catalog(kind):
    with urllib.request.urlopen(f'{BUCKET}{SOURCES[kind][0]}/collection.json', timeout=60) as response:
        links = json.load(response)['links']
    return {Path(link['href']).stem for link in links if link['rel'] == 'item'}


def download(job):
    """One sheet at 8 m or 16 m, from the matching COG overview."""
    kind, level, name = job
    path = SHEETS / kind / str(level) / f'{name}.npy'
    if path.exists():
        return
    folder, native = SOURCES[kind]
    options = {} if level == native else {'overview_level': int(math.log2(level // native)) - 1}
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY=5, GDAL_HTTP_RETRY_DELAY=2,
                      GDAL_HTTP_TIMEOUT=120, GDAL_CACHEMAX=64):
        with rasterio.open(f'/vsicurl/{BUCKET}{folder}/{name}.tiff', **options) as source:
            if source.crs.to_epsg() != 2193 or source.res != (level, level) or (source.bounds.left, source.bounds.top) != sheet_origin(name):
                raise ValueError(f'{kind} {name}: unexpected grid {source.res} {source.bounds}')
            data = source.read(1, masked=True).filled(np.nan).astype('float32')
    if data.shape != (HEIGHT // level, WIDTH // level):
        raise ValueError(f'{kind} {name}: unexpected size {data.shape}')
    save(path, data)


def merge_sheet(job):
    level, name = job
    folder = SHEETS / 'merged'
    last = folder / str(LEVELS[-1]) / f'{name}.npy'
    if last.exists() and (folder / str(level) / f'{name}.npy').exists():
        return
    left, top = sheet_origin(name)
    pad = math.ceil(FEATHER / level) + 1
    box = (left - pad * level, top - HEIGHT - pad * level, left + WIDTH + pad * level, top + pad * level)
    data = merge(window('lidar', level, box)[0], window('contour', level, box)[0], level)[pad:-pad, pad:-pad]
    save(folder / str(level) / f'{name}.npy', data)
    if level == 8:
        data = block_mean(data, 2)
        save(folder / '16' / f'{name}.npy', data)
    for coarse in LEVELS[2:]:
        save(folder / str(coarse) / f'{name}.npy', block_mean(data, coarse // 16))


def nztm_box(tile, pad=0):
    b = mercantile.xy_bounds(tile)
    box = transform_bounds('EPSG:3857', 'EPSG:2193', *b, densify_pts=21)
    return box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad


def render(tile):
    path = TILES / f'{tile.z}/{tile.x}/{tile.y}.png'
    if path.exists():
        return
    b = mercantile.bounds(tile)
    pixel = (mercantile.xy_bounds(tile).right - mercantile.xy_bounds(tile).left) / SIZE * math.cos(math.radians((b.north + b.south) / 2))
    level = level_for(pixel)
    source, (left, top) = window('merged', level, nztm_box(tile, 4 * max(level, pixel)))
    data = np.full((SIZE, SIZE), np.nan, dtype='float32')
    if np.isfinite(source).any():
        reproject(source, data, src_transform=from_origin(left, top, level, level), src_crs='EPSG:2193', src_nodata=np.nan,
                  dst_transform=from_bounds(*mercantile.xy_bounds(tile), SIZE, SIZE), dst_crs='EPSG:3857', dst_nodata=np.nan,
                  resampling=Resampling.bilinear)
    out = io.BytesIO()
    Image.fromarray(encode(quantise(np.nan_to_num(data), tile.z))).save(out, format='PNG', optimize=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(f'.{os.getpid()}.part')
    part.write_bytes(out.getvalue())
    part.replace(path)


def region_tiles(region):
    box, maxzoom = REGIONS[region]
    return [t for z in range(MINZOOM, maxzoom + 1) for t in mercantile.tiles(*box, z)]


def pack(region):
    (west, south, east, north), maxzoom = REGIONS[region]
    path = OUT / f'{region}-terrain.pmtiles'
    part = path.with_suffix('.pmtiles.tmp')
    path.parent.mkdir(parents=True, exist_ok=True)
    tiles = sorted(region_tiles(region), key=lambda t: zxy_to_tileid(t.z, t.x, t.y))
    with open(part, 'wb') as f:
        writer = Writer(f)
        for t in tiles:
            writer.write_tile(zxy_to_tileid(t.z, t.x, t.y), (TILES / f'{t.z}/{t.x}/{t.y}.png').read_bytes())
        writer.finalize({
            'tile_type': TileType.PNG, 'tile_compression': Compression.NONE,
            'min_zoom': MINZOOM, 'max_zoom': maxzoom,
            'min_lon_e7': round(west * 1e7), 'min_lat_e7': round(south * 1e7),
            'max_lon_e7': round(east * 1e7), 'max_lat_e7': round(north * 1e7),
            'center_zoom': 8, 'center_lon_e7': round((west + east) / 2 * 1e7), 'center_lat_e7': round((south + north) / 2 * 1e7),
        }, {'name': f'{region} terrain', 'encoding': 'terrarium', 'attribution': 'LINZ CC BY 4.0'})
    part.replace(path)
    print(path, len(tiles), 'tiles', path.stat().st_size, 'bytes', flush=True)


def run(pool, work, jobs, label):
    jobs = list(jobs)
    for done, _ in enumerate(pool.map(work, jobs), 1):
        if done == len(jobs) or done % max(1, len(jobs) // 10) == 0:
            print(label, f'{done}/{len(jobs)}', flush=True)


def build(regions):
    tiles = sorted({t for region in regions for t in region_tiles(region)})
    names = {kind: catalog(kind) for kind in SOURCES}
    every = names['lidar'] | names['contour']
    levels = {}
    for t in tiles:
        level = 8 if t.z == 12 else 16
        for name in select_sheets(every, nztm_box(t, 1000)):
            levels[name] = min(level, levels.get(name, level))
    jobs = [(kind, level, name) for name, level in sorted(levels.items()) for kind in SOURCES if name in names[kind]]
    # Neighbours of an 8 m sheet lend it a margin to fade over; the ones left at 16 m are outside every z12 tile.
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        run(pool, download, jobs, 'sheets')
    with concurrent.futures.ProcessPoolExecutor(8) as pool:
        run(pool, merge_sheet, [(level, name) for name, level in sorted(levels.items())], 'merged')
        run(pool, render, tiles, 'tiles')
    for region in regions:
        pack(region)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('regions', nargs='*', help=', '.join(REGIONS))
    args = parser.parse_args()
    if unknown := set(args.regions) - set(REGIONS):
        parser.error(f'unknown region {unknown}')
    build(args.regions or list(REGIONS))

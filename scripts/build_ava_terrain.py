# /// script
# requires-python = ">=3.12"
# dependencies = ["rasterio==1.5.2", "numpy==2.5.4", "pillow==13.0.0", "mercantile==1.2.1"]
# ///
"""Build local AVA 3D tiles and sampled elevation summaries from USGS 3DEP.

uv run scripts/build_ava_terrain.py [--regions paso-robles ...]
Downloads current 1/3 arc-second GeoTIFFs for selected regions, two at a time.
Napa, Willamette and Sonoma outlines come from .data/build/ava.geojson, the others
from content/us-avas.geojson. A run keeps the regions it does not build in
ava-elevation.json, so new regions join an existing build. --source s3 lists the
USGS bucket instead of asking the TNM catalog.
No production changes. Outputs .data/build/ava-terrain and ava-elevation.json.
Statistics use a 100 m UTM grid, not vineyard-level measurements.
"""
import argparse
import concurrent.futures
import contextlib
import hashlib
import json
import math
from pathlib import Path
import subprocess
from email.utils import parsedate_to_datetime
import urllib.parse
import urllib.request

import mercantile
import numpy as np
from PIL import Image
import rasterio
from rasterio.enums import Resampling
from rasterio.features import bounds, geometry_mask
from rasterio.fill import fillnodata
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, transform_geom

RAW = Path('.data/raw/ava/dem')
API = 'https://tnmaccess.nationalmap.gov/api/v1/products'
DS = 'National Elevation Dataset (NED) 1/3 arc-second Current'


BUCKET = 'https://prd-tnm.s3.amazonaws.com/'
# UTM zone (NAD83-compatible WGS 84) of the 100 m statistics grid.
UTM = {'napa':32610, 'willamette':32610, 'sonoma':32610, 'paso-robles':32610,
       'santa-barbara':32610, 'walla-walla':32611, 'finger-lakes':32618}
PIPELINE_REGIONS = ('napa', 'willamette', 'sonoma')


def bucket_catalog(box):
    """The same "current" files as the TNM catalog, one per degree, straight from the bucket."""
    items = []
    for north in range(math.floor(box[1])+1, math.ceil(box[3])+1):
        for west in range(math.floor(box[0]), math.ceil(box[2])):
            cell = f'n{north:02d}w{-west:03d}'
            url = f'{BUCKET}StagedProducts/Elevation/13/TIFF/current/{cell}/USGS_13_{cell}.tif'
            with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60) as response:
                items.append({'title':f'USGS 1/3 Arc Second {cell}', 'downloadURL':url, 'sizeInBytes':int(response.headers['Content-Length']),
                              'publicationDate':parsedate_to_datetime(response.headers['Last-Modified']).date().isoformat(), 'vendorMetaUrl':None})
    return items


def outlines(region):
    source = Path('.data/build/ava.geojson') if region in PIPELINE_REGIONS else Path('content/us-avas.geojson')
    return [f for f in json.loads(source.read_text())['features']
            if f['properties']['region'] == region or region in f['properties'].get('regions', [])]


def merge_summary(old, new):
    """Keep the entries, bounds and sources of regions this run did not build."""
    known = {i['downloadURL'] for i in new['sources']}
    return {**new, 'entries':{**old.get('entries',{}), **new['entries']}, 'regions':{**old.get('regions',{}), **new['regions']},
            'sources':[i for i in old.get('sources',[]) if i['downloadURL'] not in known]+new['sources']}


def catalog(box):
    url = API + '?' + urllib.parse.urlencode({'datasets': DS, 'bbox': ','.join(map(str, box)), 'max':100, 'offset':0, 'outputFormat':'JSON'})
    with urllib.request.urlopen(url, timeout=120) as response:
        data = json.load(response)
    if data.get('errors') or not data.get('items') or len(data['items']) != data['total']:
        raise ValueError('Incomplete USGS catalog: ' + url)
    return data['items']


def download(item):
    path = RAW / Path(urllib.parse.urlparse(item['downloadURL']).path).name
    size = item['sizeInBytes']
    if not path.exists() or path.stat().st_size != size:
        part = path.with_suffix('.tif.part')
        subprocess.run(['curl','-fLsS','--continue-at','-','--retry','2','--max-time','900',item['downloadURL'],'-o',str(part)],check=True)
        if part.stat().st_size != size:
            raise ValueError('Download size mismatch: ' + str(path))
        part.replace(path)
    print('source', path.name, size, flush=True)
    return path


def read_grid(sources, bbox, crs, width, height):
    transform = from_bounds(*bbox, width, height)
    data = np.full((height,width), np.nan, dtype='float32')
    geographic = transform_bounds(crs, 'EPSG:4326', *bbox)
    for source in sources:
        b = source.bounds
        if geographic[0] >= b.right or geographic[2] <= b.left or geographic[1] >= b.top or geographic[3] <= b.bottom:
            continue
        part = np.full_like(data, np.nan)
        reproject(rasterio.band(source,1), part, src_transform=source.transform, src_crs=source.crs,
                  src_nodata=source.nodata, dst_transform=transform, dst_crs=crs,
                  dst_nodata=np.nan, resampling=Resampling.bilinear)
        # One canonical current file per degree; overlap is only a tile margin.
        valid = np.isfinite(part)
        data[valid] = part[valid]
    return data, transform


def encode(data):
    # Keep Terrarium signed elevation semantics, including below sea level.
    value = np.round((data.astype('float64') + 32768) * 256).astype('int64')
    if np.any(value < 0) or np.any(value > 16777215):
        raise ValueError('Elevation outside Terrarium range')
    return np.stack([(value >> 16) & 255, (value >> 8) & 255, value & 255], axis=-1).astype('uint8')


def parent_quadrant(path, x, y):
    with Image.open(path) as image:
        rgb = np.asarray(image, dtype='float32')
    coarse = rgb[:,:,0]*256 + rgb[:,:,1] + rgb[:,:,2]/256 - 32768
    x,y = (x%2)*256,(y%2)*256
    return np.asarray(Image.fromarray(coarse[y:y+256,x:x+256]).resize((512,512),Image.Resampling.BILINEAR))


def build(catalog_path=None, selected_regions=("napa", "willamette", "sonoma"), output=Path(".data/build"), source="tnm"):
    out = output / "ava-terrain"
    RAW.mkdir(parents=True,exist_ok=True)
    out.mkdir(parents=True,exist_ok=True)
    all_items = {}
    regions = {}
    for region in selected_regions:
        shapes = outlines(region)
        if not shapes: raise ValueError('No AVAs for region: '+region)
        boxes = [bounds(f['geometry']) for f in shapes]
        box = [min(b[0] for b in boxes)-.05,min(b[1] for b in boxes)-.05,max(b[2] for b in boxes)+.05,max(b[3] for b in boxes)+.05]
        items = json.loads(Path(catalog_path).read_text()) if catalog_path else bucket_catalog(box) if source == 's3' else catalog(box)
        regions[region] = (shapes,box,items)
        for item in items: all_items[item['downloadURL']] = item
    items = list(all_items.values())
    print('catalog', len(items), 'files', sum(i['sizeInBytes'] for i in items), 'bytes', flush=True)
    (RAW/'catalog.json').write_text(json.dumps(items,indent=2)+'\n')
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        paths = list(pool.map(download,items))
    for region,(shapes,_,items) in regions.items():
        version = hashlib.sha256(json.dumps({'sources':[(i['downloadURL'],i['sizeInBytes']) for i in items], 'geometry':shapes, 'algorithm':3},sort_keys=True).encode()).hexdigest()
        marker = out/f'version-{region}.txt'
        if (out/region).exists() and (not marker.exists() or marker.read_text().strip() != version):
            raise ValueError(f'{region}: source changed; use a new output directory before rebuilding')
        marker.write_text(version+'\n')
    summary = {'source':'USGS 3DEP 1/3 arc-second', 'vertical_datum':'NAVD88', 'sample_m':100,
               'modifications':'NAD83 to Web Mercator, bilinear resampling, Terrarium encoding. Display-only gaps outside source coverage filled; AVA statistics exclude NoData.',
               'sources':[{k:i.get(k) for k in ('title','publicationDate','downloadURL','vendorMetaUrl')} for i in items], 'entries':{}, 'regions':{}}
    with contextlib.ExitStack() as stack:
        sources = [stack.enter_context(rasterio.open(p)) for p in paths]
        for source in sources:
            if source.crs.to_epsg() != 4269 or not math.isclose(abs(source.res[0]),1/10800,rel_tol=.001):
                raise ValueError('Unexpected USGS CRS/resolution: '+source.name)
        for region,(shapes,box,_) in regions.items():
            crs = f'EPSG:{UTM[region]}'
            for feature in shapes:
                geometry = transform_geom('EPSG:4326',crs,feature['geometry'])
                b = bounds(geometry)
                width,height = math.ceil((b[2]-b[0])/100),math.ceil((b[3]-b[1])/100)
                b = (b[0],b[3]-height*100,b[0]+width*100,b[3])
                data,transform = read_grid(sources,b,crs,width,height)
                mask = geometry_mask([geometry],out_shape=data.shape,transform=transform,invert=True)
                valid = mask & np.isfinite(data)
                if not valid.any() or valid.sum()/mask.sum() < .999:
                    raise ValueError('Incomplete AVA elevation: '+feature['properties']['name'])
                values = data[valid]
                summary['entries'][feature['properties']['id']] = {'elev_min':float(values.min()),'elev_max':float(values.max()),'elev_mean':float(values.mean()),'samples':int(values.size)}
            total = 0
            for z in range(5,14):
                for tile in mercantile.tiles(*box,z):
                    path = out/region/str(z)/str(tile.x)/(str(tile.y)+'.png')
                    if not path.exists():
                        b = mercantile.xy_bounds(tile)
                        data,_ = read_grid(sources,b,'EPSG:3857',512,512)
                        valid = np.isfinite(data)
                        if not valid.any():
                            # Entirely outside USGS coverage: inherit display-only edge
                            # extrapolation from the already-built parent, never statistics.
                            parent = out/region/str(z-1)/str(tile.x//2)/(str(tile.y//2)+'.png')
                            if not parent.exists(): raise ValueError('No elevation or parent coverage: '+str(tile))
                            data = parent_quadrant(parent, tile.x, tile.y)
                            valid = np.isfinite(data)
                        # Only outside coverage: display continuity, never used in statistics.
                        if not valid.all():
                            data = fillnodata(np.nan_to_num(data),mask=valid.astype('uint8'),max_search_distance=725)
                        path.parent.mkdir(parents=True,exist_ok=True)
                        part = path.with_suffix('.png.part')
                        Image.fromarray(encode(data)).save(part,format='PNG')
                        part.replace(path)
                    total += 1
                print(region,'zoom',z,'tiles',total,flush=True)
            summary['regions'][region] = {'bounds':box,'tiles':total}
    output = output / 'ava-elevation.json'
    if output.exists(): summary = merge_summary(json.loads(output.read_text()), summary)
    part = output.with_suffix('.json.part')
    part.write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
    part.replace(output)
    print('complete',output,flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catalog', help='Reuse an explicitly selected saved USGS catalog without querying TNM again')
    parser.add_argument('--regions', nargs='+', choices=list(UTM), default=['napa','willamette','sonoma'])
    parser.add_argument('--source', choices=['tnm','s3'], default='tnm')
    parser.add_argument('--output', type=Path, default=Path('.data/build'), help='Use a new directory when source geometry or coverage changes')
    args=parser.parse_args()
    build(args.catalog,args.regions,args.output,args.source)

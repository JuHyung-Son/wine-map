# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Collect/build Italy's small-scale administrative context, NOT wine boundaries.
uv run scripts/build_italy_context.py
Natural Earth province polygons are dissolved by their explicit `region` field.
No ownership, wine origin membership or detailed legal boundary is inferred.
"""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

REV = 'ca96624a56bd078437bca8184e78163e5039ad19'
URL = f'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{REV}/geojson/ne_10m_admin_1_states_provinces.geojson'
RAW = Path('.data/raw/italy/base')
OUT = Path('web/public/data/italy-context.geojson')
SOURCE = 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/'
LICENSE = 'https://www.naturalearthdata.com/about/terms-of-use/'

def build():
    RAW.mkdir(parents=True, exist_ok=True)
    path = RAW / f'admin1-{REV}.geojson'
    if not path.exists():
        with urlopen(URL, timeout=120) as response:
            data = response.read(60_000_001)
        if len(data) > 60_000_000:
            raise ValueError('Unexpectedly large source')
        json.loads(data)
        path.write_bytes(data)
    raw = path.read_bytes()
    selected = [f for f in json.loads(raw)['features'] if f['properties']['adm0_a3'] == 'ITA']
    assert len(selected) == 110, 'Pinned Natural Earth input changed'
    grouped = {}
    for feature in selected:
        name = feature['properties']['region']
        assert name
        geom = shape(feature['geometry'])
        assert geom.is_valid and not geom.is_empty, name
        grouped.setdefault(name, []).append(geom)
    assert len(grouped) == 20
    features = []
    for name, parts in sorted(grouped.items()):
        geom = unary_union(parts)
        assert geom.is_valid and geom.geom_type in ('Polygon', 'MultiPolygon'), name
        # Native labels only; province-derived regions are overview reference.
        label = {'Apulia':'Puglia', 'Sicily':'Sicilia'}.get(name, name)
        props = {'id':name, 'name':label, 'kind':'administrative_reference', 'approx':True,
                 'source_url':SOURCE, 'source_type':'secondary', 'license':'public-domain', 'scale':'1:10m'}
        for geometry in [geom, geom.representative_point()]:
            features.append({'type':'Feature','properties':props,'geometry':mapping(geometry)})
    provenance = {'source_url':URL,'license_url':LICENSE,'accessed':'2026-10-22',
                  'sha256':hashlib.sha256(raw).hexdigest(),'input_features':len(selected),
                  'regions':20,'method':'Dissolve ITA provinces by the source region field; representative points for labels only.',
                  'limitations':'Small-scale administrative reference, not current cadastral or appellation boundaries.'}
    fc = {'type':'FeatureCollection','provenance':provenance,'features':features}
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(fc,ensure_ascii=False,separators=(',',':'))+'\n')
    (RAW/'manifest.json').write_text(json.dumps(provenance,indent=2)+'\n')
    print(f'{len(features)} features, {OUT.stat().st_size} bytes, {provenance["sha256"]}')
if __name__ == '__main__':
    build()

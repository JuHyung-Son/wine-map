# /// script
# requires-python = ">=3.12"
# dependencies = ["pyshp==3.0.3", "pyproj==3.7.2", "shapely==2.1.2"]
# ///
"""Import the CC BY 4.0 Piemonte DOCG production zones, not MGA or vineyard eligibility."""
import hashlib
import io
import json
from pathlib import Path
import zipfile
import shapefile
from pyproj import CRS, Transformer
from shapely.geometry import shape, mapping
from shapely.ops import transform

RAW = Path('.data/raw/italy/piemonte-boundaries/aree_produzione_vini.zip')
DOWNLOAD = 'https://www.datigeo-piem-download.it/direct/Geoportale/RegionePiemonte/AGRICOLTURA/Aree_vini_DOC_DOCG/aree_produzione_vini.zip'
METADATA = 'https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67'
SOURCE = {'name':'Regione Piemonte · Aree di produzione vini DOC/DOCG', 'url':METADATA, 'type':'official', 'accessed':'2026-10-22'}

def write(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n')

def build():
    catalog = json.loads(Path('content/origins.json').read_text())
    report = {'source_url':DOWNLOAD, 'metadata_url':METADATA, 'accessed':'2026-10-22', 'dataset_revision':'2025-10-14', 'license':'CC-BY-4.0', 'sha256':hashlib.sha256(RAW.read_bytes()).hexdigest(), 'source_crs':'EPSG:32632', 'output_crs':'EPSG:4326', 'features':[]}
    with zipfile.ZipFile(RAW) as archive:
        stem = 'aree_produzione_vini'
        crs = CRS.from_wkt(archive.read(stem+'.prj').decode())
        assert crs.to_epsg() == 32632
        reader = shapefile.Reader(**{ext:io.BytesIO(archive.read(stem+'.'+ext)) for ext in ('shp','shx','dbf')}, encoding='utf-8')
        project = Transformer.from_crs(crs, 4326, always_xy=True).transform
        for row in reader.iterShapeRecords():
            name = row.record['denominazi']
            if name not in ('Barolo','Barbaresco'):
                continue
            assert row.record['tipo'] == 'DOCG'
            origin_id = name.lower()
            original = shape(row.shape.__geo_interface__)
            assert original.is_valid and 30e6 < original.area < 80e6
            geometry = transform(project, original)
            assert geometry.is_valid
            west,south,east,north = geometry.bounds
            assert 7.8 < west < east < 8.3 and 44.4 < south < north < 44.9
            properties = {'id':origin_id, 'D_DO':name+' DOCG', 'label':'', 'name':name, 'designation':'DOCG', 'meaning':'appellation', 'source_url':METADATA, 'download_url':DOWNLOAD, 'license':'CC-BY-4.0', 'approx':False, 'dataset_revision':'2025-10-14', 'source_id':row.record['id']}
            fc = {'type':'FeatureCollection', 'provenance':{k:v for k,v in report.items() if k!='features'}, 'features':[{'type':'Feature', 'properties':properties, 'geometry':mapping(geometry)}]}
            path = f'/data/{origin_id}-boundary.geojson'
            write('web/public'+path, fc)
            origin = next(o for o in catalog['origins'] if o['id']==origin_id)
            origin['boundary'] = {'url':path, 'meaning':'appellation', 'source':SOURCE, 'license':'CC-BY-4.0', 'approx':False, 'bbox':list(geometry.bounds)}
            if not any(s['url']==METADATA for s in origin['sources']):
                origin['sources'].append(SOURCE)
            report['features'].append({'id':origin_id, 'area_km2':original.area/1e6, 'bbox':list(geometry.bounds), 'vertices':len(original.exterior.coords)})
    assert {f['id'] for f in report['features']} == {'barolo','barbaresco'}
    write('content/origins.json', catalog)
    report['limits'] = ['Production zones only: not MGA, vineyard registration/suitability or ownership.', 'MGA vectors are not imported: OIKOS redistribution terms remain unconfirmed.']
    write('docs/piemonte-boundaries-import-report.json', report)
    print(json.dumps(report, ensure_ascii=False))

if __name__ == '__main__':
    build()

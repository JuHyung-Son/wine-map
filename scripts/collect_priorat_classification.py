#!/usr/bin/env python3
"""Build an auditable research dataset, not live classification assertions.

Run: uv run --with pymupdf --with shapely --with pyproj python scripts/collect_priorat_classification.py
Inputs are the downloaded official PDFs and existing approved DOQ GIS snapshots.
No name/proximity matching, inferred ownership, code padding or gap filling.
"""
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path

import pymupdf
from pyproj import Geod
from shapely.geometry import shape

RAW = Path('.data/raw/priorat')
OUT = Path('.data/build/priorat-classification')
DATE = '2026-10-21'
GIS = 'https://gis2.moval.es/doqpriorat/visor/'
PDF_BASE = 'https://www.doqpriorat.org/wp-content/uploads/2022/06/'
# Page grouping visually checked against the official tables. Dates are snapshot
# dates, NOT first-recognition dates or effective vintages.
GROUPS = [
    ('clos-mogador', 'Clos Mogador', 4, 'VinyaClassificada', [0, 1], 25.1965),
    ('coma-blanca', 'Coma Blanca', 4, 'VinyaClassificada', [2], 2.8260),
    ('clos-fonta', 'Clos Fontà', 4, 'VinyaClassificada', [3], 5.9367),
    ('ermita', "L’Ermita", 5, 'GranVinyaClassificada', [0], 1.9793),
    ('mas-de-la-rosa', 'Vall Llach Mas de la Rosa', 5, 'GranVinyaClassificada', [1], 3.7644),
    ('tossal-den-bou', '1902 Tossal del Bou', 5, 'GranVinyaClassificada', [2], 3.2195),
]
LEVELS = ['DOQ Priorat', 'Vi de Vila', 'Vi de Paratge', 'Vinya Classificada', 'Gran Vinya Classificada']


def match_codes(codes, features):
    index = defaultdict(list)
    for f in features:
        index[f['properties']['name']].append(f)
    matched, missing, ambiguous = [], [], []
    if len(codes) != len(set(codes)):
        raise ValueError('Duplicate registry code within a vineyard')
    for code in codes:
        rows = index[code]
        if not rows:
            missing.append(code)
        elif len(rows) != 1:
            ambiguous.append(code)
        else:
            matched.append((code, rows[0]))
    return matched, missing, ambiguous


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def build():
    parcels = json.loads((RAW / 'parcel.json').read_text())['features']
    places = json.loads(Path('.data/build/priorat.json').read_text())['boundaries']['features']
    geod = Geod(ellps='WGS84')
    records, matched_features = [], []
    for ident, name, level, doc, pages, area in GROUPS:
        pdf = pymupdf.open(RAW / 'classification' / (doc + '.pdf'))
        codes = [code for page in pages for code in re.findall(r'\b[A-Z]{2}\d{2,3}\b', pdf[page].get_text())]
        assert codes, name
        matches, missing, ambiguous = match_codes(codes, parcels)
        total_area = 0
        invalid = []
        for code, f in matches:
            g = shape(f['geometry'])
            assert g.geom_type in ('Polygon', 'MultiPolygon') and not g.is_empty
            assert .6 < g.bounds[0] < g.bounds[2] < 1 and 41 < g.bounds[1] < g.bounds[3] < 41.4
            if not g.is_valid:
                invalid.append(code)
            ha = abs(geod.geometry_area_perimeter(g)[0]) / 10000
            total_area += ha
            matched_features.append(dict(type='Feature', geometry=f['geometry'], properties=dict(
                vineyard_id=ident, name=name, level=level, classification=LEVELS[level-1],
                registry_code=code, gis_id=f['properties']['gid'],
                gis_municipality=f['properties']['county'], gis_paratge=f['properties']['rural_lo'],
                registry_date='2022-06-01', accessed=DATE, registry_url=PDF_BASE+doc+'.pdf',
                geometry_source=GIS, geometry_area_ha=round(ha,6), geometry_valid=g.is_valid,
                geometry_status='historical-registry-code-match-not-current-certified-boundary',
                vineyard_code_coverage_complete=not(missing or ambiguous))))
        records.append(dict(id=ident,name=name,level=level,classification=LEVELS[level-1],
            source_url=PDF_BASE+doc+'.pdf',source_pages=[p+1 for p in pages],registry_date='2022-06-01',accessed=DATE,
            effective_vintage=None,registered_area_ha=area,registry_codes=codes,
            matched_codes=[c for c,_ in matches],missing_codes=missing,ambiguous_codes=ambiguous,
            invalid_geometry_codes=invalid,matched_gis_area_ha=round(total_area,6),
            area_difference_ha=round(total_area-area,6),
            status='all-listed-codes-matched' if not(missing or ambiguous) else 'partial-listed-codes-matched',
            current_certification_verified=False))
    lower=[]
    for f in places:
        level=2 if f['properties']['kind']=='village' else 3
        lower.append(dict(type='Feature',geometry=f['geometry'],properties={**f['properties'],
            'level':level,'classification':LEVELS[level-1],'source_url':GIS,'accessed':DATE,
            'meaning':'geographic-origin-unit; does not certify individual wines'}))
    assert sum(f['properties']['level']==2 for f in lower)==12
    assert sum(f['properties']['level']==3 for f in lower)==469
    write(OUT/'origin-units.geojson',dict(type='FeatureCollection',features=lower))
    write(OUT/'classified-parcels.geojson',dict(type='FeatureCollection',features=matched_features))
    manifest=dict(accessed=DATE,status='research-collected-not-integrated-or-deployed',
        levels=[dict(level=i+1,name=n) for i,n in enumerate(LEVELS)],
        classification_source='https://www.doqpriorat.org/els-noms-de-la-terra/',
        level_1=dict(status='official-raster-boundary-and-exclusion-zones-collected; vector-unavailable-in-advertised-WFS',
            source=GIS,requests=json.loads((RAW/'classification/wms-requests.json').read_text())),
        level_2=dict(count=12,file=str(OUT/'origin-units.geojson')),
        level_3=dict(count=469,file=str(OUT/'origin-units.geojson'),note='Current GIS count; not the 459 count announced in 2019.'),
        vineyards=records,geometry_file=str(OUT/'classified-parcels.geojson'),
        limitations=['2022 register is historical, not a verified complete 2026 register.',
          'Current GIS geometries matched to historical registry codes; area differences retained, no boundary gap filled.',
          'Invalid source geometries are preserved and flagged, not repaired or certified for rendering.',
          'CO55 in official PDF is not silently converted to CO055.',
          'Paratge and village boundaries do not establish wine certification or ownership.',
          'No Google place coordinates used to infer vineyard polygons.'],
        producer_grade_records=[dict(name='1903 Coma de Cases',vintage=2023,level=4,
            source='https://masdoix.com/es/nuestros-vinos/',accessed=DATE,geometry=None,
            status='producer-confirmed wine classification; no registry parcel codes'),
            dict(name='1902 Tossal d’en Bou',vintage=2023,level=5,
            source='https://masdoix.com/es/nuestros-vinos/',accessed=DATE,
            status='producer-confirmed wine classification; not a new boundary certification')],
        unresolved_candidates=[dict(name='Les Aubaguetes',source='https://enoturista.cat/article/vinya-classificada-priorat/',
            status='conflicting secondary classification claims; no accepted grade or polygon')],
        raw_files=[dict(path=str(p),sha256=hashlib.sha256(p.read_bytes()).hexdigest()) for p in sorted((RAW/'classification').glob('*')) if p.is_file()])
    write(Path('docs/priorat-classification-research-2026-10-21.json'),manifest)
    print(json.dumps(dict(villages=12,paratges=469,registry_vineyards=len(records),
        registry_codes=sum(len(r['registry_codes']) for r in records),matched_parcels=len(matched_features),
        complete_code_matches=sum(r['status']=='all-listed-codes-matched' for r in records),
        missing={r['name']:r['missing_codes'] for r in records if r['missing_codes']},
        invalid={r['name']:r['invalid_geometry_codes'] for r in records if r['invalid_geometry_codes']}),ensure_ascii=False,indent=2))


if __name__ == '__main__':
    build()

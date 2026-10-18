"""Fetch official Rhône geology, cadastre, hydro and elevation sources (no API keys).

Usage: python3 scripts/fetch_rhone_sources.py [geology|cadastre|hydro|dem]
Two concurrent archive downloads at most; WFS pages are sequential.
"""
import argparse
import concurrent.futures
import json
import pathlib
import time
import zipfile
import subprocess
import xml.etree.ElementTree as ET
from fetch_wfs import fetch

ROOT = pathlib.Path('.data/raw')
DEPARTMENTS = ('07', '26', '30', '42', '69', '84')


def download(url, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        part = path.with_suffix(path.suffix + '.part')
        subprocess.run(['curl', '-fL', '--retry', '2', '--retry-delay', '2', url, '-o', str(part)], check=True)
        part.replace(path)
    print(path, path.stat().st_size, flush=True)


def geology(dept):
    d = dept.zfill(3)
    archive = ROOT / 'geol' / (d + '.zip')
    download(f'https://infoterre.brgm.fr/telechargements/BDCharm50/GEO050K_HARM_{d}.zip', archive)
    out = ROOT / 'geol' / d
    out.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            base = pathlib.PurePosixPath(name).name
            if f'GEO050K_HARM_{d}_S_FGEOL_2154.' in base:
                (out / base).write_bytes(z.read(name))


def cadastre(dept):
    download(f'https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/departements/{dept}/cadastre-{dept}-lieux_dits.json.gz', ROOT / 'cadastre' / f'lieux_dits-{dept}.json.gz')


def elevation():
    # Discover current 5 m archive names from IGN's public Atom catalogue.
    names = []
    page, pages = 1, 1
    while page <= pages:
        url = f'https://data.geopf.fr/telechargement/resource/RGEALTI?limit=500&pageSize=500&page={page}'
        root = ET.fromstring(subprocess.check_output(['curl', '-fSs', url]))
        pages = int(root.attrib["{https://data.geopf.fr/annexes/ressources/xsd/gpf_dl.xsd}pagecount"])
        for entry in root.findall('{http://www.w3.org/2005/Atom}entry'):
            name = entry.find('{http://www.w3.org/2005/Atom}title').text
            if '_5M_ASC_' in name and any('_D' + d.zfill(3) + '_' in name for d in DEPARTMENTS):
                names.append(name)
        time.sleep(.3)
        page += 1
    if len(names) != len(DEPARTMENTS):
        raise RuntimeError(f'Expected six DEM archives, found {names}')
    for name in names:
        archive = ROOT / 'dem' / (name + '.7z')
        download(f'https://data.geopf.fr/telechargement/download/RGEALTI/{name}/{name}.7z', archive)
        dept = name.split('_D')[1].split('_')[0]
        out = ROOT / 'dem' / 'asc' / dept
        out.mkdir(parents=True, exist_ok=True)
        subprocess.run(['7zz', 'e', '-y', str(archive), '*.asc', '-r', '-o' + str(out)], check=True, stdout=subprocess.DEVNULL)


def hydro():
    bbox = '43.3,3.8,45.7,6.1'
    for name, layers in [('cours_d_eau-rhone', ['cours_d_eau']), ('surface-rhone', ['surface_hydrographique', 'plan_d_eau'])]:
        out = ROOT / 'hydro' / (name + '.geojson')
        if out.exists():
            continue
        features = []
        for layer in layers:
            features.extend(fetch('BDTOPO_V3:' + layer, bbox))
            time.sleep(.3)
        out.parent.mkdir(exist_ok=True, parents=True)
        out.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}))
        print(out, len(features), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=['geology', 'cadastre', 'hydro', 'dem'])
    args = parser.parse_args()
    if args.kind == 'dem':
        elevation()
    elif args.kind == 'hydro':
        hydro()
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(geology if args.kind == 'geology' else cadastre, DEPARTMENTS))

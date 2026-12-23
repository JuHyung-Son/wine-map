# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""uv run scripts/build_south_america.py [--catalog FILE]

Chilean DOs and Argentine IGs whose legal text names whole comunas, provinces or departments.
Each outline is the union of those administrative units and nothing else. Places the law does not
define that way get no outline; they are listed in docs/south-america-sources-2026-12-22.md.
--catalog also writes the matching content/origins.json entries.
"""
import argparse
import csv
import hashlib
import io
import json
import re
import unicodedata
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

import shapely as s
from shapely.geometry import mapping, shape

OUT = Path(__file__).resolve().parents[1] / "web/public/data"
ACCESSED = "2026-12-22"

# Public copies of the official layers, pinned to a commit. The hash covers the files read from the archive.
AR = dict(
    archive="https://codeload.github.com/mgaitan/departamentos_argentina/zip/a3b3e106ac0b16ac9531c24539e6dc662ba8add1",
    sha256="51187aadc8f9c5f5e4e8603e961e7e3fd023fa60c98d3983e545ab55365c8c2d",
    name="Instituto Geográfico Nacional (Argentina) · SIG 250 · departamentos",
    url="https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG",
    license="IGN Argentina terms of use", tolerance=0.002)
CL = dict(
    archive="https://codeload.github.com/pachadotdev/chilemapas/zip/3642507f91e6dba74382c7e480411f86e0c4c0a9",
    sha256="f5783cca6472d94b80571f70885bda211182396fcfe0245e4e9e14a54bf5856d",
    name="Instituto Nacional de Estadísticas (INE, Chile) · Censo 2017 · comunas, via chilemapas",
    url="https://github.com/pachadotdev/chilemapas",
    # The package says Apache-2.0, but INE publishes the underlying data under share-alike terms:
    # https://www.ine.gob.cl/terminos-de-uso-y-licencia-de-datos-abiertos
    license="CC-BY-SA-4.0", tolerance=0.001)

SAG = dict(name="SAG · Decreto 464 de 1994, zonificación vitícola",
           url="https://sag.cl/sites/default/files/decreto_ndeg_464.pdf", type="official", accessed=ACCESSED)
DO_2025 = dict(name="Diario Oficial · 14-05-2025, modifica Decreto 464 (Región Austral, Rapa Nui)",
               url="https://www.diariooficial.interior.gob.cl/publicaciones/2025/05/14/44148/01/2643653.pdf",
               type="official", accessed=ACCESSED)
IURA = dict(name="iura.cl · Decreto 464, artículo 1", url="https://iura.cl/dto-464-minagri/1",
            type="secondary", accessed=ACCESSED)
INV_LIST = dict(name="INV · I.G. y D.O.C. de la República Argentina (18-04-2024)",
                url="https://www.argentina.gob.ar/sites/default/files/i.g._y_d.o.c._de_la_republica_argentina18_de_abril_2024.pdf",
                type="official", accessed=ACCESSED)
C32 = dict(name="INV · Resolución C.32/2002", url="https://www.argentina.gob.ar/normativa/nacional/norma-79896/texto",
           type="official", accessed=ACCESSED)
C37 = dict(name="INV · Resolución C.37/2002", url="https://www.argentina.gob.ar/normativa/nacional/norma-80806/texto",
           type="official", accessed=ACCESSED)

# Keys of SOURCE_COLORS in web/src/map/cartography.ts.
SLATE, PINE, OCHRE, WINE, MAUVE, CLAY, OLIVE, GOLD = (
    "#658eb7", "#4d9276", "#e8ad66", "#ec94ac", "#b9a5ee", "#ef9278", "#c2d580", "#ffdc96")


def P(*names):
    """Whole provinces."""
    return [("province", n) for n in names]


def C(*names):
    """Whole comunas."""
    return [("comuna", n) for n in names]


def area(name, *more):
    """An área bounded by the comuna of its own name and any others the decree adds."""
    return name, C(name, *more)


# Decreto 464, art. 1. origin id: (name, region, level, colour, limits, áreas, sources)
# An área with None has no whole-comuna limit in the text, or a limit that could not be confirmed.
MAIPO_PROVINCES = ("Santiago", "Cordillera", "Chacabuco", "Maipo", "Melipilla", "Talagante")
CHILE = {
    "maipo": ("Valle del Maipo", "maipo", "Subregión", CLAY, P(*MAIPO_PROVINCES), [
        ("Santiago", C("Peñalolén", "La Florida")), area("Pirque"), area("Puente Alto", "La Pintana"),
        area("Buin", "Paine", "San Bernardo"), area("Isla de Maipo"),
        area("Talagante", "Peñaflor", "El Monte", "Padre Hurtado"), area("Melipilla", "San Pedro"), area("Alhué"),
        area("María Pinto"), area("Colina"), area("Calera de Tango"), area("Til Til"), area("Lampa")]),
    "colchagua": ("Valle de Colchagua", "colchagua", "Zona", CLAY, P("Colchagua", "Cardenal Caro"), [
        area("San Fernando"), area("Chimbarongo"), area("Nancagua", "Placilla"), area("Santa Cruz", "Chépica"),
        area("Palmilla"), area("Peralillo"), area("Lolol"), area("Marchigüe"), area("Litueche"), area("La Estrella"),
        area("Paredones"), area("Pumanque"), ("Los Lingues", None), ("Apalta", None)]),
    "cl-copiapo": ("Valle de Copiapó", "chile-wine", "Subregión", GOLD, P("Copiapó"), []),
    "cl-huasco": ("Valle del Huasco", "chile-wine", "Subregión", GOLD, P("Huasco"), []),
    "cl-elqui": ("Valle del Elqui", "chile-wine", "Subregión", OCHRE, P("Elqui"),
                 [area("La Serena"), area("Vicuña"), area("Paiguano")]),
    "cl-limari": ("Valle del Limarí", "chile-wine", "Subregión", OCHRE, P("Limarí"),
                  [area("Ovalle"), area("Monte Patria"), area("Punitaqui"), area("Río Hurtado")]),
    "cl-choapa": ("Valle del Choapa", "chile-wine", "Subregión", OCHRE, P("Choapa"), [area("Salamanca"), area("Illapel")]),
    "cl-aconcagua": ("Valle del Aconcagua", "chile-wine", "Subregión", SLATE,
                     P("San Felipe de Aconcagua", "Los Andes", "Quillota"),
                     [area(n) for n in ("Panquehue", "Quillota", "Hijuelas", "Catemu", "Llaillay", "San Felipe",
                                        "Santa María", "Calle Larga", "San Esteban")]),
    "cl-casablanca": ("Valle de Casablanca", "chile-wine", "Subregión", SLATE, C("Casablanca"), []),
    "cl-san-antonio": ("Valle de San Antonio", "chile-wine", "Subregión", SLATE, P("San Antonio"),
                       [area("Cartagena"), area("Algarrobo"), ("Lo Abarca", None)]),
    "cl-leyda": ("Valle de Leyda", "chile-wine", "Zona", SLATE, C("San Antonio", "Santo Domingo"),
                 [area("Santo Domingo"), ("San Juan", None)]),
    "cl-marga-marga": ("Valle del Marga-Marga", "chile-wine", "Área", SLATE, C("Quilpué"), []),
    "cl-zapallar": ("Zapallar", "chile-wine", "Área", SLATE, C("Zapallar"), []),
    "cl-rapel": ("Valle del Rapel", "chile-wine", "Subregión", CLAY, P("Cachapoal", "Colchagua", "Cardenal Caro"), []),
    "cl-cachapoal": ("Valle del Cachapoal", "chile-wine", "Zona", CLAY, P("Cachapoal"), [
        area("Rancagua", "Graneros", "Mostazal", "Codegua", "Olivar"), area("Requínoa"),
        area("Rengo", "Malloa", "Quinta de Tilcoco"), area("Peumo", "Pichidegua", "Las Cabras", "San Vicente"),
        area("Machalí"), area("Coltauco")]),
    "cl-curico": ("Valle de Curicó", "chile-wine", "Subregión", CLAY, P("Curicó") + C("Río Claro"), []),
    "cl-teno": ("Valle del Teno", "chile-wine", "Zona", CLAY, C("Teno", "Romeral", "Rauco", "Hualañé", "Vichuquén"),
                [area("Rauco", "Hualañé"), area("Romeral", "Teno"), area("Vichuquén"), ("Licantén", None)]),
    "cl-lontue": ("Valle del Lontué", "chile-wine", "Zona", CLAY, C("Curicó", "Molina", "Sagrada Familia", "Río Claro"),
                  [area("Molina", "Río Claro", "Curicó"), area("Sagrada Familia")]),
    "cl-maule": ("Valle del Maule", "chile-wine", "Subregión", CLAY,
                 C("Talca", "Constitución", "Curepto", "Empedrado", "Maule", "Pelarco", "Pencahue", "San Clemente",
                   "San Rafael") + P("Linares") + C("Cauquenes"), []),
    "cl-claro": ("Valle del Claro", "chile-wine", "Zona", CLAY,
                 C("Talca", "San Clemente", "Pencahue", "Maule", "Pelarco", "San Rafael", "Empedrado", "Curepto"),
                 [area("Talca", "Maule", "Pelarco"), area("Pencahue"), area("San Clemente"), area("San Rafael"),
                  area("Empedrado"), area("Curepto")]),
    "cl-loncomilla": ("Valle del Loncomilla", "chile-wine", "Zona", CLAY,
                      C("San Javier", "Villa Alegre", "Retiro", "Parral", "Linares", "Yerbas Buenas", "Colbún", "Longaví"),
                      [area("San Javier"), area("Villa Alegre"), area("Parral"), area("Linares", "Yerbas Buenas"),
                       area("Colbún"), area("Longaví"), area("Retiro")]),
    "cl-tutuven": ("Valle del Tutuvén", "chile-wine", "Zona", CLAY, C("Cauquenes"), [area("Cauquenes")]),
    "cl-itata": ("Valle del Itata", "chile-wine", "Subregión", PINE,
                 C("Chillán", "Coelemu", "Ránquil", "Quillón", "Portezuelo", "Ninhue", "Treguaco", "Quirihue",
                   "San Nicolás", "Bulnes", "San Carlos", "Florida"),
                 [area("Chillán", "Bulnes", "San Carlos", "Chillán Viejo", "Ñiquén"), area("Quillón", "Ránquil", "Florida"),
                  area("Portezuelo", "Ninhue", "Quirihue", "San Nicolás"), area("Coelemu", "Treguaco")]),
    "cl-biobio": ("Valle del Biobío", "chile-wine", "Subregión", PINE, C("Yumbel", "Nacimiento", "Mulchén", "Negrete", "Laja"),
                  [area("Yumbel", "Laja"), area("Mulchén", "Nacimiento", "Negrete")]),
    "cl-malleco": ("Valle del Malleco", "chile-wine", "Subregión", PINE,
                   C("Angol", "Collipulli", "Ercilla", "Los Sauces", "Lumaco", "Purén", "Renaico", "Traiguén", "Victoria"),
                   [area("Traiguén")]),
    "cl-cautin": ("Valle del Cautín", "chile-wine", "Subregión", MAUVE, C("Perquenco", "Galvarino"), []),
    "cl-osorno": ("Valle de Osorno", "chile-wine", "Subregión", MAUVE,
                  C("Osorno", "San Pablo", "Purranque", "La Unión", "Futrono"), []),
    "cl-chiloe": ("Chiloé", "chile-wine", "Subregión", MAUVE, P("Chiloé"), []),
    "cl-rapa-nui": ("Rapa Nui - Isla de Pascua", "chile-wine", "Área", OLIVE, C("Isla de Pascua"), []),
}
# These contain other mapped origins, so only their outline is drawn.
OUTLINE_ONLY = {"cl-rapel", "cl-curico", "cl-maule", "cl-leyda", "ar-cuyo"}
# The decree gives these áreas comunas that the sentence limiting their valley does not name.
OUTSIDE_PARENT = {("cl-itata", "Chillán"): {"Chillán Viejo", "Ñiquén"}}
AUSTRAL = {"cl-cautin", "cl-osorno", "cl-chiloe", "cl-rapa-nui"}

# C.32/2002 art. 1 names these ten provinces. The INV list names the units of Valle de Uco and Cuyo.
UCO = ("San Carlos", "Tunuyán", "Tupungato")
ARGENTINA = {
    "mendoza": ("Mendoza", "mendoza", WINE, P("Mendoza"), [C32, INV_LIST]),
    "uco-valley": ("Valle de Uco", "uco-valley", CLAY, C(*UCO), [INV_LIST, C37]),
    "ar-cuyo": ("Cuyo", "argentina-wine", GOLD, P("Mendoza", "San Juan", "San Luis"), [INV_LIST, C37]),
    **{"ar-" + key: (name, "argentina-wine", colour, P(name.removesuffix(" Argentina")), [C32, INV_LIST]) for key, name, colour in [
        ("jujuy", "Jujuy", OCHRE), ("salta", "Salta", CLAY), ("tucuman", "Tucumán", MAUVE), ("catamarca", "Catamarca", PINE),
        ("la-rioja", "La Rioja Argentina", OCHRE), ("san-juan", "San Juan", SLATE), ("cordoba", "Córdoba Argentina", CLAY),
        ("neuquen", "Neuquén", PINE), ("rio-negro", "Río Negro", MAUVE)]},
}
# Departments per province in the pinned IGN layer (CABA and the rest are not used).
AR_COUNTS = {"MENDOZA": 18, "SAN JUAN": 19, "SAN LUIS": 9, "JUJUY": 16, "SALTA": 23, "TUCUMAN": 17, "CATAMARCA": 16,
             "LA RIOJA": 18, "CORDOBA": 26, "NEUQUEN": 16, "RIO NEGRO": 13}
CL_COUNT = 345
MENDOZA = {key: name for name, key in ((n, unicodedata.normalize("NFD", n).encode("ascii", "ignore").decode().lower()) for n in (
    "Capital", "General Alvear", "Godoy Cruz", "Guaymallén", "Junín", "La Paz", "Las Heras", "Lavalle", "Luján de Cuyo",
    "Maipú", "Malargüe", "Rivadavia", "San Carlos", "San Martín", "San Rafael", "Santa Rosa", "Tunuyán", "Tupungato"))}
ALIASES = {"marchigue": "marchihue", "til til": "tiltil"}


def key(name):
    text = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower()
    return ALIASES.get(text, text)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", key(name)).strip("-")


def fetch(source, wanted):
    """Files of a pinned archive whose path matches, checked against the recorded hash."""
    with urlopen(source["archive"], timeout=300) as response:
        archive = ZipFile(io.BytesIO(response.read()))
    names = sorted(n for n in archive.namelist() if re.search(wanted, n))
    files = {n.split("/", 1)[1]: archive.read(n) for n in names}
    digest = hashlib.sha256(b"".join(files.values())).hexdigest()
    if digest != source["sha256"]:
        raise ValueError(f"{source['archive']}: unexpected content {digest}")
    return files


def argentina_units(files):
    (raw,) = files.values()
    units, counts = {}, {}
    for row in json.loads(raw)["features"]:
        province, name = row["properties"]["provincia"], row["properties"]["departamento"]
        if province not in AR_COUNTS:
            continue
        counts[province] = counts.get(province, 0) + 1
        units[key(province), key(name)] = shape(row["geometry"])
    if counts != AR_COUNTS or len(units) != sum(AR_COUNTS.values()):
        raise ValueError(f"Unexpected departments: {counts}")
    return units


def chile_units(files):
    codes = {}
    for path, raw in files.items():
        if path.endswith(".csv"):
            codes = {r["commune_id"]: r for r in csv.DictReader(io.StringIO(raw.decode()))}
    units = {}
    for path, raw in files.items():
        if not path.endswith(".geojson"):
            continue
        for row in json.loads(raw)["features"]:
            code = codes[row["properties"]["codigo_comuna"]]
            units[key(code["province_name"]), key(code["commune_name"])] = shape(row["geometry"])
    if len(units) != CL_COUNT:
        raise ValueError(f"Expected {CL_COUNT} comunas, got {len(units)}")
    return units


def members(limits, units):
    found = set()
    for kind, name in limits:
        hits = {k for k in units if k[0 if kind == "province" else 1] == key(name)}
        if not hits or (kind == "comuna" and len(hits) != 1):
            raise ValueError(f"{kind} {name}: {len(hits)} matches")
        found |= hits
    return found


def simplified(units, keep, tolerance):
    """Repair and simplify the needed units together so that shared borders stay shared."""
    names = sorted(keep)
    shapes = []
    for name in names:
        fixed = s.make_valid(units[name], method="structure")
        if abs(fixed.area - units[name].area) > fixed.area * 1e-3:
            raise ValueError(f"Repair changed {name}")
        shapes.append(fixed)
    for name, before, after in zip(names, shapes, s.coverage_simplify(shapes, tolerance)):
        if after.is_empty or before.symmetric_difference(after).area > before.area * 0.02:
            raise ValueError(f"Simplification changed {name} excessively")
        yield name, after


def outline(parts, source):
    """Union of whole units. Gaps between neighbours in the source are closed, never outer land added."""
    merged = s.union_all(parts, grid_size=0.00001)
    polygons = [s.Polygon(p.exterior) for p in s.get_parts(merged)]
    filled = sum(p.area for p in polygons) - merged.area
    if filled > merged.area * 1e-3:
        raise ValueError(f"{source}: hole of {filled} square degrees")
    result = s.orient_polygons(s.set_precision(s.union_all(polygons), 0.00001))
    if not result.is_valid or result.geom_type not in ("Polygon", "MultiPolygon"):
        raise ValueError(source)
    return result


def pair(polygon, props):
    body = max(s.get_parts(polygon), key=lambda p: p.area)
    point = body.centroid if body.contains(body.centroid) else body.representative_point()
    point = s.set_precision(point, 0.00001)
    if not polygon.contains(point):
        raise ValueError(props["name"])
    props = dict(props, bbox=[round(v, 5) for v in polygon.bounds])
    return [dict(type="Feature", properties=dict(props, label=""), geometry=mapping(polygon)),
            dict(type="Feature", properties=dict(props, label=props["name"]), geometry=mapping(point))]


def provenance(source):
    return dict(source=source["name"], source_url=source["url"], source_type="secondary", license=source["license"],
                accessed=ACCESSED, approx=False)


def build(ar, cl):
    """GeoJSON features by file name, and the origins catalogue."""
    files, origins, entries = {}, [], []

    def boundary(url, meaning, source, bbox, note):
        return dict(url=f"/data/{url}.geojson", meaning=meaning, license=source["license"], approx=False, bbox=bbox, note=note,
                    source=dict(name=source["name"], url=source["url"], type="secondary", accessed=ACCESSED))

    def add(name, polygon, props):
        rows = pair(polygon, props)
        files.setdefault(name, []).extend(rows)
        return rows[0]["properties"]["bbox"]

    chile = {i: members(d[4], cl) for i, d in CHILE.items()}
    argentina = {i: members([(k, n) for k, n in d[3]], ar if i != "uco-valley" else
                            {u: 0 for u in ar if u[0] == "mendoza"}) for i, d in ARGENTINA.items()}
    outside = {k for keys in OUTSIDE_PARENT.values() for k in members(C(*keys), cl)}
    cl = dict(simplified(cl, set().union(*chile.values()) | outside, CL["tolerance"]))
    ar = dict(simplified(ar, set().union(*argentina.values()), AR["tolerance"]))

    for i, (name, region, level, colour, _, areas) in CHILE.items():
        source = DO_2025 if i in AUSTRAL else SAG
        note = "Decreto 464가 정한 코무나 전체를 합친 경계입니다. 포도밭이나 소유 경계가 아닙니다."
        props = dict(id=i, origin_id=i, name=name, kind=level, color=colour, **provenance(CL))
        if i in OUTLINE_ONLY:
            props["fill_opacity"] = 0
        bbox = add(region, outline([cl[u] for u in sorted(chile[i])], name), props)
        origins.append(dict(
            id=i, country="CL", region_id=region, name=name, designation="DO",
            geography=dict(term="Área" if areas else level, description="Decreto 464가 코무나나 주(provincia) 단위로 정한 원산지입니다."
                           + (" 하위 구역은 área라고 부릅니다." if areas else "")),
            wine=dict(terms=["DO"], description="라벨에 산지 이름을 쓰는 조건은 Decreto 464에서 확인할 수 있습니다."),
            units_status="not_collected" if not areas else "partial" if any(a is None for _, a in areas) else "complete",
            boundary=boundary(region, "appellation", CL, bbox, note), sources=[source, IURA]))
        for unit, limits in areas:
            entry = dict(id=f"{i}-{slug(unit)}", origin_id=i, name=unit, kind="Área", boundary=None, sources=[SAG, IURA])
            if limits:
                inside = members(limits, cl)
                extra = inside - chile[i]
                if extra != members(C(*OUTSIDE_PARENT.get((i, unit), ())), cl):
                    raise ValueError(f"{unit} is not inside {name}: {extra}")
                file = f"{region}-areas"
                bbox = add(file, outline([cl[u] for u in sorted(inside)], unit), dict(
                    id=entry["id"], origin_id=i, name=unit, kind="Área", color=GOLD, **provenance(CL)))
                entry["boundary"] = boundary(file, "geographical_unit", CL, bbox, note)
            else:
                entry["sources"] = [IURA]
            entries.append(entry)

    for i, (name, region, colour, _, sources) in ARGENTINA.items():
        props = dict(id=i, origin_id=i, name=name, kind="IG", color=colour, **provenance(AR))
        if i in OUTLINE_ONLY:
            props["fill_opacity"] = 0
        bbox = add(region, outline([ar[u] for u in sorted(argentina[i])], name), props)
        whole = {"uco-valley": "INV 목록에 적힌 San Carlos·Tunuyán·Tupungato 세 데파르타멘토를 합친 범위입니다.",
                 "ar-cuyo": "INV 목록에 적힌 Mendoza·San Juan·San Luis 세 주를 합친 범위입니다."}
        origins.append(dict(
            id=i, country="AR", region_id=region, name=name, designation="IG",
            geography=dict(term="IG", description=whole.get(i, "INV 결의안 C.32/2002에 적힌 주(provincia) 전체의 범위입니다.")),
            wine=dict(terms=["IG"], description="라벨에 산지 이름을 쓰는 조건은 INV 결의안에서 확인할 수 있습니다."),
            units_status="not_collected",
            boundary=boundary(region, "appellation", AR, bbox, "행정 경계를 합친 것이며 포도밭이나 소유 경계가 아닙니다."),
            sources=sources))
    # Departments as administrative context. The three of Valle de Uco go in its own file, so none is drawn twice.
    for unit in sorted(u for u in ar if u[0] == "mendoza"):
        file = "uco-valley-departments" if unit in argentina["uco-valley"] else "mendoza-departments"
        name = MENDOZA[unit[1]]
        files.setdefault(file, []).extend(pair(outline([ar[unit]], name), dict(
            name=name, kind="departamento", source_url=AR["url"],
            note="Administrative line, not an IG, vineyard or ownership boundary")))
    return files, dict(origins=origins, units=entries)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path)
    args = parser.parse_args()
    ar = argentina_units(fetch(AR, r"/departamentos-argentina\.json$"))
    cl = chile_units(fetch(CL, r"/data_geojson/comunas/r\d\d\.geojson$|/data_csv/codigos_territoriales\.csv$"))
    files, catalog = build(ar, cl)
    for name, features in files.items():
        source = AR if name.removesuffix("-departments") in {d[1] for d in ARGENTINA.values()} else CL
        data = dict(type="FeatureCollection", attribution=source["name"], source=source["archive"], license=source["license"],
                    modifications="Administrative units named in the wine law, merged and simplified in WGS84; label points added.",
                    features=features)
        path = OUT / f"{name}.geojson"
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(name, len(features) // 2, path.stat().st_size, s.total_bounds([shape(f["geometry"]) for f in features]).round(3).tolist())
    if args.catalog:
        args.catalog.parent.mkdir(parents=True, exist_ok=True)
        args.catalog.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()

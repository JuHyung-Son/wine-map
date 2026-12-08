"""Build the Rioja map data from .data/raw/rioja (see collect_rioja.py).

Writes
- web/public/data/rioja-boundary.geojson: the MAPA DOCa polygon (outline only) and the three zones.
  A zone is the union of the municipalities the pliego lists for it (IGN geometry), clipped to the
  MAPA polygon. The pliego defines zones by municipal list, so this is a derived, not a surveyed, line.
- web/public/data/rioja-municipalities.geojson: listed municipalities (polygon + label point).
- web/src/data/rioja.json: pliego geographic names and ageing terms for the region panel.

Not drawn: the El Ternero enclave of Miranda de Ebro (no official geometry for the enclave), the
pre-1991 Lodosa vineyards, and the Viñedos Singulares (defined by SIGPAC parcels in BOE orders).
Run: uv run --with shapely python scripts/build_rioja.py
"""
import json
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

RAW = Path(".data/raw/rioja")
PLIEGO = "https://riojawine.com/wp-content/uploads/2025/11/pliego-de-condiciones-am13.pdf"
MAPA = "https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"
IGN = "https://api-features.ign.es/collections/administrativeunit"

# (pliego name, IGN municipality name, province). Pliego names that are localities map to their municipality.
ALTA = [(n, n, "La Rioja") for n in "Ábalos|Alesanco|Alesón|Anguciana|Arenzana de Abajo|Arenzana de Arriba|Azofra|Badarán|Bañares|Baños de Río Tobía|Baños de Rioja|Berceo|Bezares|Bobadilla|Briñas|Briones|Camprovín|Cañas|Cárdenas|Casalarreina|Castañares de Rioja|Cenicero|Cidamón|Cihuri|Cirueña|Cordovín|Cuzcurrita de Río Tirón|Daroca de Rioja|Entrena|Estollo|Foncea|Fonzaleche|Fuenmayor|Galbárruli|Gimileo|Haro|Hervías|Herramélluri|Hormilla|Hormilleja|Hornos de Moncalvillo|Huércanos|Lardero|Leiva|Logroño|Manjarrés|Matute|Medrano|Nájera|Navarrete|Ochánduri|Ollauri|Rodezno|Sajazarra|San Asensio|San Millán de Yécora|San Torcuato|San Vicente de la Sonsierra|Santa Coloma|Sojuela|Sorzano|Sotés|Tirgo|Tormantos|Torrecilla sobre Alesanco|Torremontalbo|Treviana|Tricio|Uruñuela|Ventosa|Villalba de Rioja|Villar de Torre|Villarejo|Zarratón".split("|")] + [
    ("Canillas", "Canillas de Río Tuerto", "La Rioja"), ("Cellórigo", "Cellorigo", "La Rioja"),
    ("El Ternero (enclave)", "Miranda de Ebro", "Burgos"),
]
ORIENTAL = [(n, n, "La Rioja") for n in "Agoncillo|Aguilar del Río Alhama|Alberite|Alcanadre|Aldeanueva de Ebro|Alfaro|Arnedillo|Arnedo|Arrúbal|Ausejo|Autol|Bergasa|Calahorra|Cervera del Río Alhama|Clavijo|Corera|Cornago|El Redal|Galilea|Grávalos|Herce|Igea|Murillo de Río Leza|Nalda|Pradejón|Préjano|Quel|Ribafrecha|Rincón de Soto|Santa Eulalia Bajera|Tudelilla|Villamediana de Iregua|Villarroya".split("|")] + [
    ("Albelda", "Albelda de Iregua", "La Rioja"), ("Bergasilla", "Bergasillas Bajera", "La Rioja"),
    ("El villar de Arnedo", "El Villar de Arnedo", "La Rioja"), ("Lagunilla de Jubera", "Lagunilla del Jubera", "La Rioja"),
    ("Leza del Río Leza", "Leza de Río Leza", "La Rioja"), ("Molinos de Ocón", "Ocón", "La Rioja"), ("Ocón (La Villa)", "Ocón", "La Rioja"),
    ("Muro de aguas", "Muro de Aguas", "La Rioja"), ("Santa Engracia de Jubera (Zona Norte)", "Santa Engracia del Jubera", "La Rioja"),
] + [(n, n, "Navarra") for n in "Andosilla|Aras|Bargota|Azagra|Mendavia|San Adrián|Sartaguda|Viana".split("|")]
ALAVESA = [(p, m, "Álava") for p, m in [
    ("Baños de Ebro", "Baños de Ebro/Mañueta"), ("Barriobusto", "Oyón-Oion"), ("Cripán", "Kripan"), ("Elciego", "Elciego"),
    ("Elvillar de Álava", "Elvillar/Bilar"), ("Labastida", "Labastida/Bastida"), ("Labraza", "Oyón-Oion"), ("Laguardia", "Laguardia"),
    ("Lanciego", "Lanciego/Lantziego"), ("Lapuebla de Labarca", "Lapuebla de Labarca"), ("Leza", "Leza"), ("Moreda de Álava", "Moreda de Álava/Moreda Araba"),
    ("Navaridas", "Navaridas"), ("Oyón", "Oyón-Oion"), ("Salinillas de Buradón", "Labastida/Bastida"), ("Samaniego", "Samaniego"),
    ("Villabuena de Álava", "Villabuena de Álava/Eskuernaga"), ("Yécora", "Yécora/Iekora"),
]]
ZONES = [("rioja-alta", "Rioja Alta", "#d9825b", ALTA), ("rioja-alavesa", "Rioja Alavesa", "#78a9d1", ALAVESA), ("rioja-oriental", "Rioja Oriental", "#e6a23c", ORIENTAL)]
# Municipalities the pliego includes only in part; there is no official geometry for the included part.
PARTIAL = {"Miranda de Ebro": "El Ternero enclave only", "Santa Engracia del Jubera": "Zona Norte only"}
ROUND = 5


def rnd(geom):
    def r(c):
        return [r(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], ROUND), round(c[1], ROUND)]
    g = mapping(geom)
    return {"type": g["type"], "coordinates": r(g["coordinates"])}


def main():
    doca_feature = json.loads((RAW / "mapa-rioja-doca.geojson").read_text())["features"][0]
    assert doca_feature["properties"]["cal_ds_codigo"] == "DO23"
    doca = shape(doca_feature["geometry"])
    assert doca.is_valid
    munis = {}
    for f in json.loads((RAW / "ign-municipios-bbox.geojson").read_text())["features"]:
        p = f["properties"]
        if p["codnut3"] in ("ES230", "ES211", "ES220", "ES412"):
            assert p["nameunit"] not in munis, p["nameunit"]
            munis[p["nameunit"]] = (p, shape(f["geometry"]).buffer(0))

    boundary = [{"type": "Feature", "properties": {"D_DO": "DOCa Rioja", "label": "", "kind": "doca", "fill_opacity": 0, "source": "MAPA · Zonas de Calidad Diferenciada: Vinos (2014) · CC BY 4.0"}, "geometry": rnd(doca)}]
    muni_out, units, zone_of = [], [], {}
    for zid, zname, color, rows in ZONES:
        drawn = []
        for i, (pliego, muni, province) in enumerate(rows):
            assert muni in munis, muni
            props, geom = munis[muni]
            assert zone_of.setdefault(muni, zname) == zname, muni
            code = props["nationalcode"][-5:]
            units.append({"province_code": code[:2], "province": f"{zname} · {province}", "municipality_code": code[2:], "municipality": muni, "population_unit_code": f"{i:06d}", "name": pliego})
            if muni in PARTIAL or muni in drawn:
                continue
            assert geom.intersection(doca).area / geom.area > 0.98, muni
            drawn.append(muni)
        zone = unary_union([munis[m][1] for m in drawn]).intersection(doca)
        assert zone.is_valid and not zone.is_empty
        zone = zone.simplify(0.0001, preserve_topology=True)
        boundary.append({"type": "Feature", "properties": {"D_DO": zname, "id": zid, "kind": "zone", "color": color, "fill_opacity": 0.16, "municipalities": len(drawn)}, "geometry": rnd(zone)})
        for m in drawn:
            props, geom = munis[m]
            base = {"name": m, "zone": zname, "kind": "municipality", "source_url": IGN, "note": "Listed municipality (pliego); administrative line, not a vineyard or ownership boundary"}
            if m == "Santa Engracia del Jubera":
                base["note"] = "Only the Zona Norte is in the DOCa; the line is the whole municipality"
            g = geom.simplify(0.0001, preserve_topology=True)
            muni_out.append({"type": "Feature", "properties": base, "geometry": rnd(g)})
            muni_out.append({"type": "Feature", "properties": base, "geometry": rnd(geom.representative_point())})
    # Santa Engracia is partial; draw its outline (with a note) but leave it out of the zone fill.
    props, geom = munis["Santa Engracia del Jubera"]
    note = {"name": "Santa Engracia del Jubera", "zone": "Rioja Oriental", "kind": "municipality", "partial": True, "source_url": IGN, "note": "Only the Zona Norte is in the DOCa (pliego); the line is the whole municipality"}
    muni_out.append({"type": "Feature", "properties": note, "geometry": rnd(geom.simplify(0.0001, preserve_topology=True))})
    muni_out.append({"type": "Feature", "properties": note, "geometry": rnd(geom.representative_point())})

    out = Path("web/public/data")
    (out / "rioja-boundary.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": boundary}, ensure_ascii=False, separators=(",", ":")))
    (out / "rioja-municipalities.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": muni_out}, ensure_ascii=False, separators=(",", ":")))
    aging = [
        {"name": "Crianza", "red": {"total_months_min": 24, "oak_months_min": 12}, "white_rose": {"total_months_min": 18, "oak_months_min": 6}},
        {"name": "Reserva", "red": {"total_months_min": 36, "oak_months_min": 12}, "white_rose": {"total_months_min": 24, "oak_months_min": 6}},
        {"name": "Gran Reserva", "red": {"total_months_min": 60, "oak_months_min": 24}, "white_rose": {"total_months_min": 48, "oak_months_min": 6}},
    ]
    Path("web/src/data/rioja.json").write_text(json.dumps({"source": PLIEGO, "units": units, "aging": aging}, ensure_ascii=False, indent=1) + "\n")
    print(f"zones {[f['properties']['municipalities'] for f in boundary[1:]]}, municipalities {len(muni_out) // 2}, pliego names {len(units)}")


main()

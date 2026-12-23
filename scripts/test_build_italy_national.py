# /// script
# requires-python = ">=3.12"
# dependencies = ["pyshp==3.0.3", "pyproj==3.7.2", "pypdf==6.1.1", "shapely==2.1.2"]
# ///
"""uv run scripts/test_build_italy_national.py. Synthetic shapes check the rules, not any real boundary."""
import json
import sqlite3
import struct
import tempfile
import unittest
from pathlib import Path

import build_italy_national as b
from shapely.geometry import box, shape

TERRITORY = {"Toscana": box(10, 42, 12, 44), "Piemonte": box(7, 44, 9, 46)}


def entry(name="Prova", number="PDO-IT-A0001", scheme="PDO"):
    return dict(names=b.names([name]), scheme=scheme, number=number, gi="EUGI1")


class Rules(unittest.TestCase):
    def test_names_and_file_numbers(self):
        self.assertEqual(b.key("AMARONE VALPOLICELLA"), b.key("Amarone della Valpolicella"))
        self.assertNotEqual(b.key("Bolgheri"), b.key("Bolgheri Sassicaia"))
        self.assertEqual(b.names(["Alto Adige / dell'Alto Adige / Südtirol"])[2], "Südtirol")
        self.assertEqual(b.file_tail("PDO-IT-A1896"), b.file_tail("PDO-IT-01896"))
        self.assertEqual(b.read_terms("Barolo DOCG PDO-IT-A1389\nEtna   DOC  PDO-IT-A0773"), {"1389": "DOCG", "773": "DOC"})
        with self.assertRaises(ValueError):
            b.read_terms("DOCG PDO-IT-A1389 DOC PDO-IT-A1389")

    def test_register_keeps_registered_italian_wine(self):
        row = dict(productType="WINE", countries=["IT"], status="registered", giType="PGI",
                   protectedNames=["Toscana / Toscano"], giIdentifier="EUGI2")
        rows = [row, {**row, "status": "cancelled"}, {**row, "countries": ["FR"]}, {**row, "productType": "FOOD"}]
        self.assertEqual([r["names"] for r in b.read_register(rows)], [["Toscana", "Toscano"]])

    def test_regional_zone_wins_only_when_it_covers_the_appellation(self):
        zone = box(11, 43, 11.2, 43.2)
        zones = {("prova", "PDO"): {"Toscana": zone}}
        inside, across = {"1": box(11, 43, 11.3, 43.3)}, {"1": box(11.5, 43, 13, 43.3)}
        self.assertEqual(b.pick(entry(), zones, inside, TERRITORY), (zone, ["Toscana"]))
        self.assertEqual(b.pick(entry(), zones, across, TERRITORY), (across["1"], []))
        self.assertEqual(b.pick(entry(), {}, inside, TERRITORY), (inside["1"], []))
        # No independent outline: a partial zone must not be published as the whole one.
        self.assertEqual(b.pick(entry(), zones, {}, TERRITORY), (None, ["Toscana"]))
        igt = {(b.key("Toscana"), "PGI"): {"Toscana": zone}}
        self.assertEqual(b.pick(entry("Toscana", "", "PGI"), igt, {}, TERRITORY), (zone, ["Toscana"]))

    def test_catalogue_entry_and_drawing_order(self):
        big, small = box(11, 43, 11.6, 43.5), box(11.1, 43.1, 11.2, 43.2)
        a = b.origin(entry("Sant'Antimo"), "DOC", big, [])
        c = b.origin(entry("Brunello di Montalcino"), "DOCG", small, ["Toscana"])
        self.assertEqual((a["region_id"], a["boundary"]["approx"], a["boundary"]["license"]), ("montalcino", True, "CC-BY-4.0"))
        self.assertEqual((c["boundary"]["approx"], c["boundary"]["license"]), (False, "CC-BY-4.0"))
        features = b.collection([(c, small), (a, big)])["features"]
        self.assertEqual([f["properties"]["id"] for f in features[::2]], ["sant-antimo", "brunello-di-montalcino"])
        self.assertEqual([f["properties"]["label"] for f in features[:2]], ["", "Sant'Antimo"])
        same = b.collection([(c, small), (dict(a, id="x", name="Rosso"), small)])["features"]
        self.assertEqual([f["properties"]["label"] for f in same[1::2]], ["Rosso\nBrunello\u00a0di\u00a0Montalcino", ""])
        self.assertTrue(shape(features[0]["geometry"]).contains(shape(features[1]["geometry"])))
        wide = b.feature(b.origin(entry("Grande"), "DOC", box(10, 42, 12, 44), []), box(10, 42, 12, 44))
        self.assertEqual(wide["properties"]["fill_opacity"], 0)

    def test_existing_entries_keep_their_text(self):
        old = dict(id="toscana", country="IT", region_id="chianti-classico", name="Toscana", designation="IGT",
                   geography=dict(term="IGP / PGI", description="old"), boundary=None)
        catalog = dict(origins=[dict(id="barolo", region_id="barolo"), old], units=[])
        new = [b.origin(entry("Toscana", "", "PGI"), "IGT", box(11, 43, 12, 44), ["Toscana"]),
               b.origin(entry("Bolgheri"), "DOC", box(10.5, 43, 10.6, 43.1), [])]
        once = b.keep_existing(catalog, new)
        self.assertEqual((once[0]["geography"], once[0]["region_id"], once[0]["boundary"]["url"]),
                         (old["geography"], "italy-wine", "/data/italy-wine.geojson"))
        self.assertEqual(once, b.keep_existing(dict(origins=once), new))
        with self.assertRaises(ValueError):
            b.keep_existing(catalog, [dict(new[1], id="barolo")])

    def test_unit_names_and_layer(self):
        self.assertEqual(b.title("TERRE DI VINCI"), "Terre di Vinci")
        self.assertEqual(b.title("ST. JOSEF"), "St. Josef")
        self.assertEqual(b.title("PENON-HOFSTATT"), "Penon-Hofstatt")
        o = b.origin(entry("Alto Adige"), "DOC", box(11, 46, 12, 47), ["Alto Adige"])
        rows = [(n, o, "UGA", b.UGA_SOURCE, "CC0-1.0", g) for n, g in (("Söll", box(11, 46, 11.1, 46.1)), ("Tirol", box(11, 46, 11.5, 46.5)))]
        units, layer = b.unit_layer(rows, "x.geojson", "#a583b2", 3)
        self.assertEqual([u["id"] for u in units], ["alto-adige-uga-tirol", "alto-adige-uga-soll"])
        self.assertEqual([f["geometry"]["type"] for f in layer["features"]], ["Polygon", "Point"] * 2)
        with self.assertRaises(ValueError):
            b.unit_layer(rows + rows[:1], "x.geojson", "#a583b2", 3)

    def test_vigna_names_and_projected_source(self):
        flat = b.transform(b.Transformer.from_crs(4326, 25832, always_xy=True).transform, box(11, 46, 11.01, 46.01))
        rows = ["ST. MICHAELS LEITEN- S. MICHELE", "HUB UND LEITH", "FELDMARSCHALL VON FENNER"] + [f"V{i}" for i in range(82)]
        data = dict(numberMatched=85, crs=dict(properties=dict(name="urn:ogc:def:crs:EPSG::25832")),
                    features=[dict(properties=dict(NAME_DE=n), geometry=b.mapping(flat)) for n in rows])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "bolzano-vigna.json"
            path.write_text(json.dumps(data))
            found = b.read_vigna(Path(folder))
            path.write_text(json.dumps(dict(data, numberMatched=84, features=data["features"][:84])))
            with self.assertRaises(ValueError):
                b.read_vigna(Path(folder))
        self.assertEqual([n for n, _ in found[:3]], ["St. Michaels Leiten / S. Michele", "Hub und Leith", "Feldmarschall von Fenner"])
        self.assertAlmostEqual(found[0][1].bounds[0], 11, 4)

    def test_layer_spellings(self):
        self.assertEqual(b.names(["TOSCANO O TOSCANA"]), ["TOSCANO", "TOSCANA"])

    def test_geometry_checks(self):
        with self.assertRaises(ValueError):
            b.clean(box(0, 43, 1, 44))
        zone = box(11, 43, 11.5, 43.4).difference(box(11.2, 43.1, 11.21, 43.11))
        simple = b.simplify(zone, 60)
        self.assertTrue(simple.is_valid)
        self.assertAlmostEqual(b.km2(simple) / b.km2(zone), 1, 2)

    def test_reads_geopackage(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "x.gpkg"
            db = sqlite3.connect(path)
            db.execute("CREATE TABLE gpkg_geometry_columns (table_name, column_name)")
            db.execute("INSERT INTO gpkg_geometry_columns VALUES ('EU_PDO', 'Shape')")
            db.execute("CREATE TABLE gpkg_spatial_ref_sys (srs_id, organization_coordsys_id)")
            db.execute("INSERT INTO gpkg_spatial_ref_sys VALUES (3035, 3035)")
            db.execute("CREATE TABLE EU_PDO (PDOid, Shape)")
            flat = b.transform(b.TO_METRES, box(11, 43, 11.2, 43.2))
            blob = b"GP\0\x03" + struct.pack("<i4d", 3035, 0, 0, 0, 0) + flat.wkb
            db.execute("INSERT INTO EU_PDO VALUES ('PDO-IT-A0007', ?), ('PDO-FR-A0007', ?)", (blob, blob))
            db.commit()
            db.close()
            zones = b.read_eu(path)
        self.assertEqual(list(zones), ["7"])
        self.assertAlmostEqual(zones["7"].bounds[0], 11, 5)

    def test_refuses_unread_licences(self):
        with self.assertRaisesRegex(ValueError, "licence"):
            b.build(Path("/nonexistent"), ["Veneto"], Path("/nonexistent"))


if __name__ == "__main__":
    unittest.main()

# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/test_build_austria.py"""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import shapely as s
from shapely.geometry import mapping, shape

import build_austria
from build_austria import (COLORS, CORE, COUNTS, OUT, PDO_SHA256, PDOS, UNITS_OUT, bgld_rieden, display, growing_area, noe_rieden,
                           pdo_features, units, write_units)


class PDO(unittest.TestCase):
    def test_committed_files_hold_every_pdo_once(self):
        seen = []
        for name in (*CORE, "austria"):
            data = json.loads((OUT / f"{name}.geojson").read_text())
            self.assertEqual(data["source_sha256"], PDO_SHA256)
            for area, label in zip(data["features"][::2], data["features"][1::2], strict=True):
                p = area["properties"]
                seen.append(p["pdo"])
                polygon = shape(area["geometry"])
                self.assertTrue(polygon.is_valid)
                self.assertTrue(polygon.contains(shape(label["geometry"])))
                self.assertEqual([p["label"], label["properties"]["label"]], ["", p["name"]])
                self.assertTrue(p["approx"])
        self.assertEqual(sorted(seen), sorted(PDOS))

    def test_rejects_a_missing_pdo(self):
        with self.assertRaisesRegex(ValueError, "Expected the 24"):
            pdo_features(dict(features=[]))


def noe(site, box=(15.4, 48.39, 15.41, 48.4), sub="keine Subriede", **changes):
    return dict(type="Feature", id=site, geometry=mapping(s.box(*box)), properties=dict(
        KGNR=12345, KGNAME="Dürnstein", PGNAME="Dürnstein", PBNAME="Krems-Land", WEINBAURIEDE1=site,
        WEINBAURIEDE2=sub, UMSETZUNG_STATUS="Verordnung") | changes)


def bgld(name, code="300010100", ring="47.94 16.72 47.94 16.73 47.95 16.73 47.95 16.72 47.94 16.72"):
    return f"""<c xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:elu="http://inspire.ec.europa.eu/schemas/elu/4.0"
        xmlns:base="http://inspire.ec.europa.eu/schemas/base/3.3"><elu:ExistingLandUseObject><gml:name>{name}</gml:name>
        <base:localId>{code}</base:localId><gml:Polygon srsName="http://www.opengis.net/def/crs/EPSG/0/4326"><gml:exterior>
        <gml:posList>{ring}</gml:posList></gml:exterior></gml:Polygon></elu:ExistingLandUseObject></c>"""


class LowerAustria(unittest.TestCase):
    def build(self, *features):
        with patch.dict(COUNTS, noe=len(features)):
            return list(noe_rieden(dict(features=list(features), totalFeatures=len(features))))

    def test_keeps_a_subsite_apart_from_its_parent(self):
        rows = self.build(noe("Achleiten"), noe("Achleiten", sub="Himmelreich"))
        self.assertEqual([(p["id"], p["name"], p.get("parent"), p["origin_id"]) for p, _ in rows], [
            ("at-ried-12345-achleiten", "Achleiten", None, "wachau"),
            ("at-ried-12345-achleiten-himmelreich", "Himmelreich", "Achleiten", "wachau")])

    def test_leaves_out_vineyard_land_without_a_name(self):
        self.assertEqual([p["name"] for p, _ in self.build(noe(build_austria.UNNAMED), noe("Klaus"))], ["Klaus"])

    def test_names_the_parent_and_tells_equal_names_apart(self):
        rows = self.build(noe("Kögl"), noe("Kögl", KGNR=2, KGNAME="Stein"), noe("Kögl", sub="Hut"), noe("Steiner"))
        names = {u["name"] for u in units(rows, "/x", build_austria.NOE)}
        self.assertEqual(names, {"Kögl (Dürnstein)", "Kögl (Stein)", "Hut (Kögl)", "Steiner"})

    def test_growing_areas_follow_the_wine_law(self):
        for municipality, district, area in [
            ("Spitz", "Krems-Land", "wachau"), ("Krems an der Donau", "Krems-Stadt", "kremstal"), ("Langenlois", "Krems-Land", "kamptal"),
            ("Atzenbrugg", "Tulln", "traisental"), ("Klosterneuburg", "Tulln", "wagram"), ("Stetteldorf am Wagram", "Korneuburg", "wagram"),
            ("Stetten", "Korneuburg", "weinviertel"), ("Emmersdorf an der Donau", "Melk", "niederoesterreich")]:
            self.assertEqual(growing_area(municipality, district), area, municipality)
        with self.assertRaisesRegex(ValueError, "Unknown district"):
            growing_area("Zwettl", "Zwettl")

    def test_fails_on_unexpected_input(self):
        renamed = noe("A")
        del renamed["properties"]["WEINBAURIEDE1"]
        for f, message in [(renamed, "fields changed"), (noe(""), "without a name"), (noe("A", UMSETZUNG_STATUS="Entwurf"), "not in force"),
                           (noe("A", (10, 48.1, 10.1, 48.2)), "outside its state")]:
            with self.assertRaisesRegex(ValueError, message):
                self.build(f)
        with self.assertRaisesRegex(ValueError, "Expected 3333"):
            list(noe_rieden(dict(features=[noe("A")], totalFeatures=1)))


class Burgenland(unittest.TestCase):
    def build(self, *pages):
        with patch.dict(COUNTS, bgld=len(pages)):
            return list(bgld_rieden(pages))

    def test_reads_latitude_first_and_splits_subsite_names(self):
        [(plain, area), (sub, _)] = self.build(bgld("Goldberg"), bgld("Riedname: Wolfsbach | Subriedname: Kreuzjoch", "300020310"))
        self.assertEqual([round(v, 4) for v in area.bounds], [16.72, 47.94, 16.73, 47.95])
        self.assertEqual((plain["id"], plain["name"], plain["origin_id"]), ("at-ried-b300010100", "Goldberg", "burgenland"))
        self.assertEqual((sub["name"], sub["parent"]), ("Kreuzjoch", "Wolfsbach"))

    def test_fails_on_unexpected_input(self):
        for page in (bgld(""), bgld("A | B"), bgld("A", code="1")):
            with self.assertRaisesRegex(ValueError, "Unexpected record"):
                self.build(page)
        with self.assertRaisesRegex(ValueError, "Expected 1315"):
            list(bgld_rieden([bgld("A")]))


class Files(unittest.TestCase):
    def test_keeps_small_vineyards_when_simplifying(self):
        area = s.Point(15.4, 48.4).buffer(0.0001)
        self.assertLess(abs(display(area).area / area.area - 1), 0.1)

    def test_committed_units_follow_the_drawn_rieden(self):
        with TemporaryDirectory() as folder:
            write_units(units_out=Path(folder))
            for name in ("niederoesterreich", "burgenland"):
                self.assertEqual((Path(folder) / f"{name}.json").read_text(), (UNITS_OUT / f"{name}.json").read_text())

    def test_committed_files_hold_every_riede_once(self):
        seen, origins = [], {}
        for name in (*CORE, "niederoesterreich", "burgenland"):
            rows = json.loads((OUT / f"{name}-rieden.geojson").read_text())["features"]
            for area, label in zip(rows[::2], rows[1::2], strict=True):
                p, polygon = area["properties"], shape(area["geometry"])
                self.assertTrue(polygon.is_valid and polygon.area > 0, p["id"])
                self.assertTrue(polygon.contains(shape(label["geometry"])), p["id"])
                self.assertEqual(p, label["properties"])
                self.assertEqual(p.get("color"), COLORS[p["origin_id"]])
                seen.append(p["id"])
                origins.setdefault(name, set()).add(p["origin_id"])
        self.assertEqual(len(seen), sum(COUNTS.values()) - 119)  # 119 records are vineyard land without a name
        self.assertEqual(len(set(seen)), len(seen))
        self.assertEqual({n: origins[n] for n in (*CORE, "burgenland")}, {n: {n} for n in (*CORE, "burgenland")})
        self.assertEqual(origins["niederoesterreich"], {"weinviertel", "wagram", "traisental", "carnuntum", "thermenregion", "niederoesterreich"})


if __name__ == "__main__":
    unittest.main()

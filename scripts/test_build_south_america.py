# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""uv run scripts/test_build_south_america.py"""
import json
import unittest

import shapely as s
from shapely.geometry import shape

from build_south_america import ARGENTINA, CHILE, OUT, C, P, members, outline, simplified

UNITS = {("maipo", "buin"): s.box(0, 0, 1, 1), ("maipo", "paine"): s.box(1, 0, 2, 1),
         ("limari", "ovalle"): s.box(5, 0, 6, 1), ("talca", "san rafael"): s.box(7, 0, 8, 1),
         ("mendoza", "san rafael"): s.box(9, 0, 10, 1)}


def areas(name):
    data = json.loads((OUT / f"{name}.geojson").read_text())
    return {f["properties"]["name"]: shape(f["geometry"]) for f in data["features"] if f["geometry"]["type"] != "Point"}


class Limits(unittest.TestCase):
    def test_selects_whole_units_and_rejects_missing_or_ambiguous_names(self):
        self.assertEqual(members(P("Maipo") + C("Ovalle"), UNITS), {("maipo", "buin"), ("maipo", "paine"), ("limari", "ovalle")})
        for limits in (C("Apalta"), P("Curicó"), C("San Rafael")):
            with self.assertRaises(ValueError):
                members(limits, UNITS)

    def test_closes_slivers_but_not_real_holes(self):
        block = s.box(0, 0, 1, 1)
        sliver = s.Polygon(block.exterior, [s.box(0.5, 0.5, 0.51, 0.51).exterior])
        self.assertAlmostEqual(outline([sliver], "sliver").area, 1)
        with self.assertRaises(ValueError):
            outline([s.Polygon(block.exterior, [s.box(0.2, 0.2, 0.8, 0.8).exterior])], "hole")

    def test_simplification_keeps_shared_borders(self):
        left, right = (dict(simplified(UNITS, {("maipo", "buin"), ("maipo", "paine")}, 0.01))[k] for k in (("maipo", "buin"), ("maipo", "paine")))
        self.assertEqual(left.intersection(right).length, 1)


class Files(unittest.TestCase):
    def test_every_place_is_drawn_once_with_a_label_inside(self):
        for name in ("maipo", "maipo-areas", "colchagua", "colchagua-areas", "chile-wine", "chile-wine-areas",
                     "mendoza", "mendoza-departments", "uco-valley", "uco-valley-departments", "argentina-wine"):
            data = json.loads((OUT / f"{name}.geojson").read_text())
            for polygon, label in zip(data["features"][::2], data["features"][1::2], strict=True):
                area = shape(polygon["geometry"])
                self.assertTrue(area.is_valid, polygon["properties"]["name"])
                self.assertTrue(area.contains(shape(label["geometry"])))
                self.assertEqual([polygon["properties"]["label"], label["properties"]["label"]], ["", label["properties"]["name"]])
        self.assertEqual({d[1] for d in (*CHILE.values(), *ARGENTINA.values())},
                         {"maipo", "colchagua", "chile-wine", "mendoza", "uco-valley", "argentina-wine"})

    def test_towns_fall_in_the_expected_outlines(self):
        chile, maipo = areas("chile-wine"), areas("maipo")["Valle del Maipo"]
        self.assertTrue(maipo.contains(s.Point(-70.65, -33.45)))  # Santiago
        self.assertTrue(areas("colchagua-areas")["Santa Cruz"].contains(s.Point(-71.365, -34.64)))
        self.assertTrue(chile["Valle de Casablanca"].contains(s.Point(-71.41, -33.32)))
        self.assertTrue(chile["Valle del Lontué"].contains(s.Point(-71.24, -34.98)))  # Curicó
        self.assertFalse(maipo.contains(s.Point(-70.74, -34.17)))  # Rancagua
        uco = areas("uco-valley")["Valle de Uco"]
        self.assertTrue(uco.contains(s.Point(-69.15, -33.37)))  # Tupungato
        self.assertFalse(uco.contains(s.Point(-68.33, -34.61)))  # San Rafael
        self.assertEqual(sorted(areas("uco-valley-departments")), ["San Carlos", "Tunuyán", "Tupungato"])
        self.assertEqual(len(areas("mendoza-departments")), 15)
        self.assertLess(uco.difference(areas("mendoza")["Mendoza"]).area, uco.area * 1e-4)


if __name__ == "__main__":
    unittest.main()

# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.1.2", "pyproj==3.7.2"]
# ///
"""uv run scripts/test_build_portugal.py"""
import json
import unittest

from shapely.geometry import box

import build_portugal as b


def unit(code, concelho, name, group="vila real", x=0):
    return {"code": code, "concelho": concelho, "name": name, "group": group, "epsg": 3763,
            "geom": box(x, 0, x + 5000, 5000), "members": b.members(name)}


UNITS = [
    unit("1", "Alijó", "União das freguesias de Carlão e Amieiro"),
    unit("2", "Alijó", "Favaios", x=5000),
    unit("3", "Lagoa", "Porches", "faro"),
    unit("4", "Lagoa", "Água de Pau", "sao miguel"),
]


class Names(unittest.TestCase):
    def test_members(self):
        self.assertEqual(b.members("União das freguesias de Carlão e Amieiro"), [{"carlao"}, {"amieiro"}])
        self.assertEqual(b.members("Lamego (Almacave e Sé)"), [{"almacave", "lamego almacave"}, {"se", "lamego se"}])

    def test_merged_parish_is_partial(self):
        chosen, partial = b.resolve(UNITS, [{"concelho": "Alijó", "freguesias": ["Carlão", "Favaios"]}])
        self.assertEqual([u["code"] for u in chosen], ["1", "2"])
        self.assertEqual(partial, {"1"})
        _, partial = b.resolve(UNITS, [{"concelho": "Alijó", "freguesias": ["Carlão", "Amieiro"]}])
        self.assertEqual(partial, set())

    def test_restored_parish_drops_the_rest_of_its_former_union(self):
        apart = [unit("5", "Vagos", "Covão do Lobo"), unit("6", "Vagos", "Fonte de Angeão", x=5000)]
        chosen, partial = b.resolve(apart, [{"concelho": "Vagos", "freguesias": ["Covão do Lobo"]}])
        self.assertEqual(([u["code"] for u in chosen], partial), (["5"], set()))

    def test_unknown_name_and_ambiguous_concelho_stop_the_build(self):
        with self.assertRaises(SystemExit):
            b.find_freguesia(UNITS, "Alijó", "Pinhão")
        with self.assertRaises(SystemExit):
            b.resolve(UNITS, [{"concelho": "Lagoa"}])
        chosen, _ = b.resolve(UNITS, [{"concelho": "Lagoa", "in": "Faro"}])
        self.assertEqual([u["code"] for u in chosen], ["3"])


class Areas(unittest.TestCase):
    def test_geopackage_geometry_with_and_without_envelope(self):
        square = box(0, 0, 2, 2)
        for flags, size in ((1, 0), (3, 32)):
            self.assertTrue(b.geometry(b"GP\0" + bytes([flags]) + bytes(4 + size) + square.wkb).equals(square))
        with self.assertRaises(SystemExit):
            b.geometry(square.wkb)

    def test_parishes_split_after_the_law_stay_in(self):
        areas = {a["id"]: a for a in json.loads(b.AREAS.read_text())["areas"]}
        for area, concelho, name in (("tavira", "Tavira", "Cabanas de Tavira*"), ("lagoa", "Loulé", "Tôr*")):
            self.assertIn(name, next(r for r in areas[area]["rules"] if r.get("concelho") == concelho)["freguesias"])

    def test_islets_are_dropped_without_slivers(self):
        rows = [unit("1", "Funchal", "Sé", "madeira"), {**unit("2", "Funchal", "Monte", "madeira"), "geom": box(5000.5, 0, 9000, 5000).union(box(90000, 0, 91000, 1000))}]
        geom, km2 = b.outline(rows, None, main_islands=True)
        self.assertEqual(geom.geom_type, "Polygon")
        self.assertEqual(len(geom.interiors), 0)
        self.assertAlmostEqual(km2, 45, places=0)

    def test_catalogue_of_areas(self):
        areas = json.loads(b.AREAS.read_text())["areas"]
        self.assertEqual(len({a["id"] for a in areas}), len(areas))
        self.assertEqual([sum(a["kind"] == k for a in areas) for k in ("DOP", "IGP", "Sub-região")], [30, 14, 44])


if __name__ == "__main__":
    unittest.main()

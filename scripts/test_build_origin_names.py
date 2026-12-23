# /// script
# requires-python = ">=3.12"
# ///
"""uv run scripts/test_build_origin_names.py"""
import json
import unittest
from collections import Counter

from build_origin_names import CATALOG, OUT, TABLE, catalogue, files

TABLE_ROWS = json.loads(TABLE.read_text())


class Names(unittest.TestCase):
    def test_collects_the_whole_register_and_scheme(self):
        self.assertEqual(len(TABLE_ROWS["NZ"]), 19)
        self.assertEqual(Counter(r["level"] for r in TABLE_ROWS["ZA"]), {
            "Overarching geographical unit": 1, "Geographical unit": 7, "Overarching region": 1, "Region": 6, "Subregion": 1,
            "District": 32, "Ward": 102})
        new = catalogue(TABLE_ROWS)
        ids = [e["id"] for e in new["origins"] + new["units"]]
        self.assertEqual(len(set(ids)), 19 + 150)
        self.assertEqual({u["name"]: u["origin_id"] for u in new["units"]}["Bottelary"], "za-stellenbosch")

    def test_rejects_an_unknown_parent(self):
        with self.assertRaises(ValueError):
            catalogue(dict(TABLE_ROWS, ZA=[dict(name="Nowhere", level="Ward", within=["Atlantis"], place=None)]))

    def test_committed_files_match_the_table_and_hold_no_boundary(self):
        new = catalogue(TABLE_ROWS)
        catalog = json.loads(CATALOG.read_text())
        self.assertEqual([o for o in catalog["origins"] if o["country"] in ("NZ", "ZA")], new["origins"])
        self.assertTrue(all(e["boundary"] is None for e in new["origins"] + new["units"]))
        for name, features in files(new, TABLE_ROWS).items():
            data = json.loads((OUT / f"{name}.geojson").read_text())
            self.assertEqual(data["features"], features, name)
            self.assertEqual({f["geometry"]["type"] for f in data["features"]}, {"Point"}, name)


if __name__ == "__main__":
    unittest.main()

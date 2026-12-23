import unittest

import shapely as s

import build_germany as g


class GermanyTest(unittest.TestCase):
    def test_reads_the_copy_block(self):
        wkb = s.to_wkb(s.box(0, 0, 100, 100), hex=True)
        sql = f"COPY public.vineyards (wlg_nr, gem_info, wkb_geometry) FROM stdin;\n460270\t\\N\t{wkb}\n\\.\n"
        rows = g.parse_register(sql)
        self.assertEqual([(r["wlg_nr"], r["gem_info"], r["geometry"].area) for r in rows], [("460270", None, 10000)])
        with self.assertRaises(ValueError):
            g.parse_register("COPY public.spatial_ref_sys (srid) FROM stdin;\n\\.\n")

    def test_refuses_a_different_edition(self):
        with self.assertRaises(ValueError):
            g.register_regions([dict(anbaugebie="Mosel", wlg_nr="1", datum=g.EDITION)])

    def test_expands_abbreviated_districts(self):
        self.assertEqual(g.bereich("Ber. Mittelhaardt/Dt."), "Mittelhaardt/Deutsche Weinstraße")
        self.assertEqual(g.bereich("Bereich Saar"), "Saar")

    def test_keeps_small_vineyards_when_simplifying(self):
        ring = s.Point(500000, 5500000).buffer(12)
        area = g.display(ring, 4, 0.03)
        self.assertTrue(area.is_valid)
        self.assertLess(abs(g.project(area, g.TO_UTM).area / ring.area - 1), 0.06)


if __name__ == "__main__":
    unittest.main()

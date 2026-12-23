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

    def test_joins_near_vineyards_and_fills_the_ground_they_enclose(self):
        # A ring of vineyards around a 3 km clearing, one more 1 km away, and a lone one of 1 ha.
        ring = s.box(0, 0, 5000, 5000).difference(s.box(1000, 1000, 4000, 4000))
        near, lone = s.box(6000, 0, 8000, 2000), s.box(20000, 0, 20100, 100)
        land = s.union_all([ring, near, lone])
        area = g.generalise(land, [])
        self.assertEqual((area.geom_type, len(area.interiors)), ("Polygon", 0))
        self.assertTrue(area.contains(ring.union(near)))
        self.assertFalse(area.intersects(lone))

    def test_keeps_distant_vineyards_apart(self):
        land = s.box(0, 0, 2000, 2000).union(s.box(4000, 0, 6000, 2000))
        self.assertEqual(len(s.get_parts(g.generalise(land, []))), 2)

    def test_gives_way_to_a_neighbour_without_touching_it(self):
        first = g.generalise(s.box(0, 0, 3000, 3000), [])
        second = g.generalise(s.box(3000, 0, 9000, 3000), [first])
        self.assertGreater(first.distance(second), 0)
        self.assertLess(first.distance(second), 100)
        self.assertEqual((second.geom_type, len(second.interiors)), ("Polygon", 0))

    def test_stops_on_an_outline_that_misses_vineyards_or_overlaps(self):
        land = s.box(400000, 5500000, 405000, 5505000)
        whole, half = g.to_wgs(land.buffer(50)), g.to_wgs(s.box(400000, 5500000, 402500, 5505000))
        g.check_outline("Whole", whole, land, [])
        with self.assertRaises(ValueError):
            g.check_outline("Half", half, land, [])
        with self.assertRaises(ValueError):
            g.check_outline("Overlap", whole, land, [half])
        with self.assertRaises(ValueError):
            g.check_outline("Hole", whole.difference(whole.centroid.buffer(0.0001)), land, [])


if __name__ == "__main__":
    unittest.main()

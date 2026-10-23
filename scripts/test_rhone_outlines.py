"""uv run --with shapely==2.1.2 --with pyshp==2.3.1 --with pyproj==3.7.2 python -m unittest discover -s scripts -p test_rhone_outlines.py"""
import unittest
from shapely.geometry import Polygon, box
from build_rhone_outlines import display_outline


class DisplayOutlinesTest(unittest.TestCase):
    def test_single_exterior_wraps_disconnected_fields_without_interior_lines(self):
        left = Polygon([(0, 0), (0, 100), (100, 100), (100, 0)], holes=[
            [(20, 20), (30, 20), (30, 30), (20, 30)]])
        right = box(150, 0, 250, 100)
        line = display_outline([left.exterior, right.exterior])
        self.assertTrue(line.is_ring)
        outer = Polygon(line)
        self.assertTrue(outer.covers(left))
        self.assertTrue(outer.covers(right))
        self.assertEqual(len(outer.interiors), 0)
        # The real input polygons, including their gap and hole, remain intact.
        self.assertEqual(len(left.interiors), 1)
        self.assertFalse(left.intersects(right))

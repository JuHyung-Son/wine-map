import unittest
from build_us_vineyards import build_feature, is_vineyard_name
from shapely.geometry import shape

class VineyardGeometryTest(unittest.TestCase):
    def test_preserves_holes_and_uses_interior_label(self):
        geometry={"type":"Polygon","coordinates":[[[0,0],[4,0],[4,4],[0,4],[0,0]],[[1,1],[1,3],[3,3],[3,1],[1,1]]]}
        f=build_feature(geometry,{"id":"test","name":""})
        self.assertEqual(shape(f["geometry"]).area,12)
        from shapely.geometry import Point
        self.assertTrue(shape(f["geometry"]).contains(Point(f["properties"]["center"])))
        self.assertEqual(f["properties"]["name"],"")
    def test_ava_is_not_an_individual_vineyard(self):
        self.assertFalse(is_vineyard_name("Dundee Hills AVA"))
        self.assertTrue(is_vineyard_name("Shea Vineyard"))

    def test_rejects_non_polygon(self):
        with self.assertRaises(ValueError):
            build_feature({"type":"Point","coordinates":[0,0]},{"id":"test"})
    def test_records_repairs(self):
        f=build_feature({"type":"Polygon","coordinates":[[[0,0],[2,2],[0,2],[2,0],[0,0]]]},{"id":"test"})
        self.assertTrue(f["properties"]["geometry_repaired"])
        self.assertTrue(shape(f["geometry"]).is_valid)
if __name__=="__main__":unittest.main()

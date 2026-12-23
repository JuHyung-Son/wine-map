# uv run --with geopandas==1.1.1 --with pyogrio==0.11.1 --with shapely==2.1.2 --with pyproj==3.7.2 --with pandas==2.3.3 \
#   --with pmtiles==3.5.0 --with mapbox-vector-tile==2.2.0 python -m unittest discover -s scripts -p test_build_vineyard_parcels.py
import struct
import unittest

import geopandas as gpd
import pandas as pd
import shapely
from shapely.geometry import Polygon, box

from build_vineyard_parcels import clean, gpkg_wkb


class VineyardParcels(unittest.TestCase):
    def test_gpkg_header_with_and_without_envelope(self):
        shape = box(0, 0, 1, 1)
        for flags, envelope in ((0b1, b""), (0b11, struct.pack("<4d", 0, 1, 0, 1))):
            blob = b"GP\0" + bytes([flags]) + struct.pack("<i", 3763) + envelope + shape.wkb
            self.assertTrue(shapely.from_wkb(gpkg_wkb(blob)).equals(shape))

    def test_clean_reprojects_repairs_and_drops_duplicates(self):
        # Montalcino in Monte Mario / Italy zone 1.
        x, y = 1_686_000, 4_770_000
        field = box(x, y, x + 100, y + 50)
        bowtie = Polygon([(x, y + 200), (x + 100, y + 300), (x + 100, y + 200), (x, y + 300)])
        shapes = gpd.GeoSeries([field, bowtie, field, None], crs=3003)
        out, places, report = clean("tuscany", shapes, pd.Series(["A", "B", "A", "C"]))
        self.assertEqual((report["raw"], report["invalid_before"], report["dropped_duplicates"], report["without_geometry"], report["parcels"]), (4, 1, 1, 1, 2))
        self.assertEqual(list(places), ["A", "B"])
        self.assertTrue(shapely.is_valid(out).all())
        lon, lat = out[0].centroid.coords[0]
        self.assertTrue(11.2 < lon < 11.4 and 43.0 < lat < 43.1, (lon, lat))

    def test_wrong_crs_is_refused(self):
        with self.assertRaises(AssertionError):
            clean("tuscany", gpd.GeoSeries([box(11, 43, 11.1, 43.1)], crs=4326), pd.Series(["A"]))


if __name__ == "__main__":
    unittest.main()

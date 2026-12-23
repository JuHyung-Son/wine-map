"""Run with the terrain script's uv environment. No network.

uv run --with rasterio==1.5.2 --with numpy==2.5.4 --with scipy==1.18.1 --with pillow==13.0.0 --with mercantile==1.2.1 --with pmtiles==3.5.0 python -m unittest scripts/test_build_nz_terrain.py
"""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build_nz_terrain
from build_nz_terrain import HEIGHT, LEVELS, REGIONS, WIDTH, block_mean, decode, encode, level_for, merge, quantise, region_tiles, save, select_sheets, sheet_origin, window

NAN = np.nan


class NZTerrainTest(unittest.TestCase):
    def test_terrarium_round_trip_keeps_quantised_heights(self):
        data = np.array([[-3.87, 0, 5.13], [1389.6, 2797.4, 3723.9]])
        for z, step in ((8, 1), (10, 1), (11, .5), (12, .25)):
            kept = quantise(data, z)
            np.testing.assert_array_equal(decode(encode(kept)), kept)
            self.assertLessEqual(np.abs(kept - data).max(), step / 2)
        with self.assertRaises(ValueError):
            encode(np.array([[40000.]]))

    def test_sheet_grid(self):
        # Published bounds of three LINZ sheets; the letters I and O are not used.
        self.assertEqual(sheet_origin('BP28'), (1660000, 5478000))
        self.assertEqual(sheet_origin('AS21'), (1492000, 6234000))
        self.assertEqual(sheet_origin('BQ28'), (1660000, 5442000))

    def test_sheet_selection(self):
        names = {'BP28', 'BP29', 'BQ28', 'BQ29', 'AS21'}
        self.assertEqual(select_sheets(names, (1670000, 5450000, 1671000, 5451000)), ['BP28'])
        self.assertEqual(select_sheets(names, (1683000, 5441000, 1685000, 5443000)), ['BP28', 'BP29', 'BQ28', 'BQ29'])
        # Touching an edge is not overlap.
        self.assertEqual(select_sheets(names, (1684000, 5442000, 1685000, 5443000)), ['BP29'])
        self.assertEqual(select_sheets(names, (0, 0, 1, 1)), [])

    def test_neighbouring_sheets_join_without_a_gap(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(build_nz_terrain, 'SHEETS', Path(folder)):
            for level in LEVELS[2:]:
                for name in ('BP28', 'BP29', 'BQ28', 'BQ29', 'BR28', 'BR29'):
                    save(Path(folder) / 'merged' / str(level) / f'{name}.npy', np.full((HEIGHT // level, WIDTH // level), 7, dtype='float32'))
                grid, corner = window('merged', level, (1661001, 5371001, 1707001, 5477001))
                self.assertTrue((grid == 7).all(), level)
                self.assertLessEqual(corner[0], 1661001)
                self.assertGreaterEqual(corner[1], 5477001)

    def test_level_is_never_coarser_than_the_pixel(self):
        self.assertEqual([level_for(p) for p in (5, 14.6, 29, 58, 116, 463, 1850)], [8, 8, 16, 32, 96, 240, 480])

    def test_lidar_wins_and_contour_fills_gaps(self):
        lidar = np.array([[10, NAN, NAN]], dtype='float32')
        contour = np.array([[20, 30, NAN]], dtype='float32')
        np.testing.assert_array_equal(merge(lidar, contour, 8, feather=0), [[10, 30, NAN]])

    def test_fade_is_limited_to_the_seam(self):
        lidar = np.full((3, 200), 100, dtype='float32')
        lidar[:, 100:] = NAN
        contour = np.full((3, 200), 110, dtype='float32')
        merged = merge(lidar, contour, 8, feather=200)
        np.testing.assert_array_equal(merged[:, 100:], 110)
        np.testing.assert_array_equal(merged[:, :75], 100)
        self.assertLess(np.abs(np.diff(merged[1])).max(), .5)

    def test_coast_keeps_pure_lidar(self):
        # No contour height beyond the LiDAR edge: sea, so nothing to fade to.
        lidar = np.array([[3, 2, NAN, NAN]], dtype='float32')
        contour = np.array([[9, 9, NAN, NAN]], dtype='float32')
        np.testing.assert_array_equal(merge(lidar, contour, 8), [[3, 2, NAN, NAN]])

    def test_block_mean_ignores_missing_cells(self):
        data = np.array([[1, 3, NAN, NAN], [NAN, 2, NAN, NAN]], dtype='float32')
        np.testing.assert_array_equal(block_mean(data, 2), [[2, NAN]])

    def test_regions_start_at_z5_and_national_tiles_stop_at_z11(self):
        for region, (_, maxzoom) in REGIONS.items():
            self.assertEqual({t.z for t in region_tiles(region)}, set(range(5, maxzoom + 1)))
        self.assertEqual(REGIONS['new-zealand'][1], 11)


if __name__ == '__main__':
    unittest.main()

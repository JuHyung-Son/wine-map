"""uv run --with rasterio==1.5.2 --with numpy==2.5.4 --with pillow==13.0.0 --with mercantile==1.2.1 python scripts/test_italy_terrain.py"""
import unittest
import mercantile
import numpy as np
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds
from build_italy_terrain import tile_grid, encode

class ItalyTerrainTest(unittest.TestCase):
    def test_nodata_is_not_sea_level_and_signed_height_is_preserved(self):
        tile = mercantile.Tile(8555,5912,14)
        b = mercantile.xy_bounds(tile); pad=(b.right-b.left)/256*4
        with MemoryFile() as mem:
            with mem.open(driver='GTiff',width=264,height=264,count=1,dtype='float32',crs='EPSG:3857',transform=from_bounds(b.left-pad,b.bottom-pad,b.right+pad,b.top+pad,264,264),nodata=-9999) as src:
                for height in (-12.5, 3323.25):
                    src.write(np.full((264,264),height,dtype='float32'),1)
                    data=tile_grid([src],tile)
                    self.assertEqual(data.shape,(256,256))
                    np.testing.assert_allclose(data,height,atol=.01)
                    rgb=encode(data).astype('float64')
                    np.testing.assert_allclose(rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768,height,atol=1/256)
                missing=np.full((264,264),42,dtype='float32'); missing[90:160,90:160]=-9999
                src.write(missing,1)
                self.assertIsNone(tile_grid([src],tile))
                self.assertIsNone(tile_grid([src],mercantile.Tile(tile.x+2,tile.y,14)))

if __name__=='__main__': unittest.main()

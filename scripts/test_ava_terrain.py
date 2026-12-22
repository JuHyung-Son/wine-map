"""Run with the terrain script's uv environment (rasterio/numpy/Pillow/mercantile)."""
import unittest
import tempfile
from pathlib import Path
from PIL import Image
import numpy as np
from rasterio.features import bounds
from rasterio.io import MemoryFile
from rasterio.transform import from_bounds
from build_ava_terrain import UTM, encode, merge_summary, outlines, read_grid, parent_quadrant

class TerrainTest(unittest.TestCase):
    def test_terrarium_signed_and_fractional(self):
        data=np.array([[-12.5,0,1234.25]],dtype='float32')
        encoded=encode(data).astype('float64')
        decoded=encoded[:,:,0]*256+encoded[:,:,1]+encoded[:,:,2]/256-32768
        np.testing.assert_allclose(decoded,data,atol=1/256)
        with self.assertRaises(ValueError): encode(np.array([[40000.]]))

    def test_display_only_parent_quadrant(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/'parent.png'
            data=np.zeros((512,512),dtype='float32')
            data[256:,256:]=125.5
            Image.fromarray(encode(data)).save(path)
            np.testing.assert_allclose(parent_quadrant(path,1,1),125.5)
            np.testing.assert_allclose(parent_quadrant(path,0,0),0)

    def test_reprojection_and_nodata(self):
        box=(-123,38,-122,39)
        with MemoryFile() as mem:
            with mem.open(driver='GTiff',width=10,height=10,count=1,dtype='float32',crs='EPSG:4269',transform=from_bounds(*box,10,10),nodata=-9999) as src:
                src.write(np.full((10,10),42,dtype='float32'),1)
                data,_=read_grid([src],box,'EPSG:4326',10,10)
                np.testing.assert_allclose(data,42,atol=.01)
                missing,_=read_grid([src],(-121,38,-120,39),'EPSG:4326',10,10)
                self.assertTrue(np.isnan(missing).all())

    def test_new_regions_have_outlines_in_their_utm_zone(self):
        for region,count in {'paso-robles':12,'santa-barbara':7,'walla-walla':2,'finger-lakes':3}.items():
            shapes=outlines(region)
            self.assertEqual(len(shapes),count)
            central=(UTM[region]-32600)*6-183
            for f in shapes: self.assertLess(abs(bounds(f['geometry'])[0]-central),4.5)

    def test_summary_keeps_other_regions(self):
        def part(name,url): return {'entries':{name:1},'regions':{name:{}},'sources':[{'downloadURL':url}]}
        merged=merge_summary(part('napa','a'),{**part('paso-robles','b'),'source':'x'})
        self.assertEqual(set(merged['regions']),{'napa','paso-robles'})
        self.assertEqual([i['downloadURL'] for i in merged['sources']],['a','b'])

if __name__=='__main__': unittest.main()

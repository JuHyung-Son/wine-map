"""uv run --with shapely --with pyproj python -m unittest discover -s scripts -p test_champagne.py"""
import unittest
from shapely.geometry import box, shape
from unittest.mock import patch
from shapely.geometry import mapping
from build_champagne import add_lieux, eligible, MIN_SHARE

class OverlayTest(unittest.TestCase):
    def test_named_area_preserves_geometry_and_parcel(self):
        area = mapping(box(0, 0, 2, 2))
        parcel = dict(properties=dict(id='51030-parcel', lieux=['LA  CÔTE AUX ENFANTS']), geometry=mapping(box(1, 1, 3, 3)))
        with patch('build_champagne.cadastre', return_value={'features': [
            dict(properties={'nom': 'LA  CÔTE AUX ENFANTS'}, geometry=area),
            dict(properties={'nom': 'UNRELATED'}, geometry=mapping(box(5, 5, 6, 6))),
        ]}):
            data = add_lieux({'features': [parcel]}, '51030')
        [lieu] = data['lieu_areas']['features']
        [label] = data['lieux']['features']
        self.assertEqual(lieu['geometry'], area)
        self.assertEqual(lieu['properties']['id'], '51030-la-cote-aux-enfants')
        self.assertEqual(label['properties']['id'], lieu['properties']['id'])
        self.assertTrue(shape(parcel['geometry']).intersection(shape(area)).covers(shape(label['geometry'])))
        self.assertEqual(data['features'], [parcel])

    def test_overlap_does_not_cut_parcel(self):
        parcel=box(0,0,100,100)
        before=parcel.wkb
        self.assertEqual(eligible(parcel,box(0,0,50,100)),MIN_SHARE)
        self.assertEqual(eligible(parcel,box(100,0,110,100)),0)
        self.assertEqual(eligible(parcel,box(-10,-10,110,110)),1)
        self.assertEqual(parcel.wkb,before)


class BuiltDataTest(unittest.TestCase):
    def test_published_parcels(self):
        import json, gzip
        from pathlib import Path
        root=Path('.data/build/champagne')
        if not (root/'index.json').exists(): self.skipTest('Champagne data not built')
        index=json.loads((root/'index.json').read_text())
        boundaries=index['boundaries']['features']
        self.assertEqual({f['properties']['id'] for f in boundaries},
                         {c['id'] for c in index['communes'] if c['status']=='ready'})
        for f in boundaries:
            code=f['properties']['id']
            self.assertTrue(f['properties']['name'])
            self.assertIn(f['geometry']['type'], ['Polygon', 'MultiPolygon'])
            raw=Path('.data/raw/champagne')/code/(index['cadastre_date']+'-communes.json.gz')
            original=json.loads(gzip.decompress(raw.read_bytes()))['features']
            self.assertEqual(f['geometry'],next(o['geometry'] for o in original if o['properties']['id']==code))
        seen=set()
        for c in index['communes']:
            self.assertRegex(c['id'],r'^\d{5}$')
            if c['status']!='ready': continue
            data=json.loads(gzip.decompress((root/(c['id']+'.json.gz')).read_bytes()))
            self.assertEqual(c['count'],len(data['features']))
            parcels={f['properties']['id']:f for f in data['features']}
            parcel_ids=set(parcels)
            for label in data['lieux']['features']:
                self.assertTrue(label['properties']['name'])
                self.assertIn(label['properties']['parcel_id'],parcel_ids)
                self.assertEqual(label['geometry']['type'],'Point')
                parcel=parcels[label['properties']['parcel_id']]
                self.assertIn(label['properties']['name'],parcel['properties']['lieux'])
                self.assertTrue(shape(parcel['geometry']).covers(shape(label['geometry'])))
            for f in data['features']:
                p=f['properties']
                self.assertNotIn(p['id'],seen)
                seen.add(p['id'])
                self.assertEqual(p['aoc_status'],'unverified')
                self.assertEqual(p['commune'],c['id'])
                self.assertGreaterEqual(p['vine_share'],MIN_SHARE)
                self.assertLessEqual(p['vine_share'],1)
                self.assertGreater(p['area_ha'],0)
            if c['id'] in ['51029','10317']:
                raw=Path('.data/raw/champagne')/c['id']/(data['cadastre_date']+'-parcelles.json.gz')
                originals={f['properties']['id']:f['geometry'] for f in json.loads(gzip.decompress(raw.read_bytes()))['features']}
                for f in data['features']: self.assertEqual(f['geometry'],originals[f['properties']['id']])

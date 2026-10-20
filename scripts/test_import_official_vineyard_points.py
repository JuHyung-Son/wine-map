import copy
import unittest
from import_official_vineyard_points import apply


class OfficialVineyardPointTest(unittest.TestCase):
    def test_apply_is_idempotent_and_preserves_existing_geography(self):
        catalog = [{'id': 'named-elevee-vineyard', 'name': 'Élevée Vineyard', 'region': 'willamette'}]
        geo = {'features': []}
        report = {'accessed': '2026-10-20', 'vineyards': [{'id': catalog[0]['id'], 'name': catalog[0]['name'],
            'lonlat': [-123.031389, 45.285556], 'source_url': 'https://www.eleveewines.com/Terroir/Place/leve-Vineyard',
            'coordinate_text': '45N 17 8; 123W 1 53'}]}
        apply(catalog, geo, report)
        before = copy.deepcopy((catalog, geo))
        apply(catalog, geo, report)
        self.assertEqual((catalog, geo), before)
        self.assertEqual(geo['features'][0]['geometry']['coordinates'], report['vineyards'][0]['lonlat'])
        self.assertNotIn('approx', geo['features'][0]['properties'])
        catalog[0]['geometry_ids'] = ['independent-field']
        with self.assertRaisesRegex(ValueError, 'Preserve'):
            apply(catalog, geo, report)

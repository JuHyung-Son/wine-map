import copy
import unittest
from import_registered_vineyard_points import apply


class RegistrationTest(unittest.TestCase):
    def test_google_place_keeps_its_provenance(self):
        catalog = [{'id': 'named-mccrea', 'name': 'McCrea Vineyard', 'region': 'sonoma'}]
        geo = {'features': []}
        report = {'accessed': '2026-10-20', 'vineyards': [
            {'id': 'named-mccrea', 'name': 'McCrea Vineyard', 'lonlat': [-122.533067, 38.3364793], 'accessed': '2026-10-26',
             'source': 'google-maps', 'location_method': 'google-maps', 'uncertainty_m': 250,
             'source_url': 'https://www.google.com/maps/place/McCrea+Vineyard/', 'reference_sources': []}]}
        apply(catalog, geo, report)
        point = geo['features'][0]
        self.assertEqual(point['properties']['source'], 'google-maps')
        self.assertEqual(point['properties']['location_method'], 'google-maps')
        self.assertTrue(point['properties']['approx'])
        self.assertEqual(point['properties']['accessed'], '2026-10-26')
        self.assertEqual(point['geometry']['coordinates'], [-122.533067, 38.3364793])

    def test_verified_synonym_uses_one_physical_location(self):
        catalog = [{'id': 'named-one', 'name': 'One', 'region': 'sonoma'},
                   {'id': 'named-two', 'name': 'Two', 'region': 'sonoma'}]
        geo = {'features': []}
        report = {'accessed': '2026-10-20', 'vineyards': [
            {'id': 'named-one', 'name': 'One', 'lonlat': [-122.8, 38.5],
             'uncertainty_m': 100, 'source_url': 'https://example.org/site', 'reference_sources': []}],
            'shared_locations': [{'id': 'named-two', 'name': 'Two', 'same_site_as': 'named-one',
                                  'reference_sources': ['https://example.org/explicit-synonym']}]}
        apply(catalog, geo, report)
        snapshot = copy.deepcopy((catalog, geo))
        apply(catalog, geo, report)
        self.assertEqual((catalog, geo), snapshot)
        self.assertEqual(catalog[0]['geometry_ids'], catalog[1]['geometry_ids'])
        self.assertEqual(len(geo['features']), 1)
        catalog[1]['geometry_ids'] = ['independent-boundary']
        with self.assertRaisesRegex(ValueError, 'Preserve'):
            apply(catalog, geo, report)

    def test_preservation_and_idempotence(self):
        catalog = [{'id': 'named-jessie', 'name': 'Jessie', 'region': 'willamette'}]
        geo = {'features': [{'properties': {'id': 'existing-boundary'}}]}
        report = {'accessed': '2026-10-20', 'vineyards': [{'id': 'named-jessie', 'name': 'Jessie', 'lonlat': [-123.126357, 45.0335], 'uncertainty_m': 100, 'source_url': 'https://example.org/map.pdf', 'reference_sources': ['https://example.gov/imagery']}]}
        apply(catalog, geo, report)
        snapshot = copy.deepcopy((catalog, geo))
        apply(catalog, geo, report)
        self.assertEqual((catalog, geo), snapshot)
        self.assertEqual(geo['features'][0]['properties']['id'], 'existing-boundary')
        self.assertTrue(geo['features'][1]['properties']['approx'])
        self.assertEqual(geo['features'][1]['properties']['uncertainty_m'], 100)
        catalog[0]['geometry_ids'].append('independent-boundary')
        with self.assertRaisesRegex(ValueError, 'Preserve'):
            apply(catalog, geo, report)
        catalog[0]['geometry_ids'] = []
        report['vineyards'][0]['uncertainty_m'] = 0
        with self.assertRaisesRegex(ValueError, 'uncertainty'):
            apply(catalog, geo, report)

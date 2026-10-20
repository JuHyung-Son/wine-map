import copy
import unittest
from import_napa_vineyard_links import apply


class CountyVineyardLinksTest(unittest.TestCase):
    def setUp(self):
        self.catalog = [{'id': 'named-test', 'name': 'Test Vineyard', 'region': 'napa', 'note': 'preserve'}]
        self.geo = {'features': [{'properties': {'id': 'napa-field-42', 'source': 'napa-county'}}]}
        self.report = {'vineyards': [{'id': 'named-test', 'name': 'Test Vineyard', 'geometry_ids': ['napa-field-42'], 'county_records': [{'objectid_1': 42, 'crop_list': 'GRAPE, WINE', 'is_active': 1}], 'query_url': 'https://example.org/42', 'name_source': 'https://example.org/name'}]}

    def test_idempotent_and_preserves_facts(self):
        self.report['vineyards'][0]['additional_identity_sources'] = ['https://example.org/rename']
        apply(self.catalog, self.geo, self.report)
        self.assertIn('https://example.org/rename', self.catalog[0]['additional_sources'])
        first = copy.deepcopy(self.catalog)
        apply(self.catalog, self.geo, self.report)
        self.assertEqual(self.catalog, first)
        self.assertEqual(self.catalog[0]['note'], 'preserve')

    def test_refuses_replacing_existing_geometry(self):
        self.catalog[0]['geometry_ids'] = ['independent-geometry']
        with self.assertRaises(ValueError):
            apply(self.catalog, self.geo, self.report)

    def test_inactive_field_rejected(self):
        self.report['vineyards'][0]['county_records'][0]['is_active'] = 0
        with self.assertRaises(ValueError):
            apply(self.catalog, self.geo, self.report)

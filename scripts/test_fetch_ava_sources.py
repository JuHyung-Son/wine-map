import copy
import unittest

from fetch_ava_sources import CATALOG, normalize


def fixture():
    return {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature',
         'properties': {'Name': name, 'Status': 'Established', 'CFR_Section': f'27 CFR {cfr}'},
         'geometry': {'type': 'Polygon', 'coordinates': [[[-123, 38], [-122, 38], [-122, 39], [-123, 38]]]}}
        for names in CATALOG.values() for name, cfr in names.items()
    ]}


class NormalizeTests(unittest.TestCase):
    def test_full_catalog_and_source_preserved(self):
        source = fixture()
        before = copy.deepcopy(source)
        result = normalize(source)
        self.assertEqual(source, before)
        self.assertEqual(len(result['features']), 30)
        self.assertEqual(len({f['id'] for f in result['features']}), 30)
        self.assertEqual(sum(f['properties']['region'] == 'napa' for f in result['features']), 18)

    def test_known_typos_and_whitespace(self):
        source = fixture()
        for f in source['features']:
            p = f['properties']
            if p['Name'] in ('Laurelwood District', 'Tualatin Hills'):
                p['CFR_Section'] = p['CFR_Section'].replace('9.', '9.9.', 1)
            p['Name'] += ' '
        result = normalize(source)
        laurel = next(f for f in result['features'] if f['properties']['name'] == 'Laurelwood District')
        self.assertEqual(laurel['properties']['cfr'], '9.269')
        self.assertEqual(laurel['properties']['CFR_Section'], '27 CFR 9.9.269')

    def test_missing_duplicate_or_unexpected(self):
        for mode in ('missing', 'duplicate', 'unexpected'):
            with self.subTest(mode=mode):
                source = fixture()
                if mode == 'missing':
                    source['features'].pop()
                elif mode == 'duplicate':
                    source['features'].append(copy.deepcopy(source['features'][0]))
                else:
                    source['features'][0]['properties']['Name'] = 'New unreviewed AVA'
                with self.assertRaises(ValueError):
                    normalize(source)

    def test_non_current_or_changed_cfr(self):
        for key, value in [('Status', 'Pending'), ('Status', 'Historic'), ('CFR_Section', '27 CFR 9.999')]:
            with self.subTest(value=value):
                source = fixture()
                source['features'][0]['properties'][key] = value
                with self.assertRaises(ValueError):
                    normalize(source)

    def test_bad_geometry(self):
        for geometry in [None, {'type': 'Polygon', 'coordinates': []},
                         {'type': 'Point', 'coordinates': [-123, 38]},
                         {'type': 'Polygon', 'coordinates': [[[0, 0], [1, 0], [1, 1], [0, 0]]]}]:
            with self.subTest(geometry=geometry):
                source = fixture()
                source['features'][0]['geometry'] = geometry
                with self.assertRaises(ValueError):
                    normalize(source)

    def test_multipolygon_preserved(self):
        source = fixture()
        g = source['features'][0]['geometry']
        g['type'] = 'MultiPolygon'
        g['coordinates'] = [g['coordinates']]
        result = normalize(source)
        self.assertTrue(any(f['geometry'] == g for f in result['features']))

    def test_partial_response_rejected(self):
        source = fixture()
        source['exceededTransferLimit'] = True
        with self.assertRaises(ValueError):
            normalize(source)


if __name__ == '__main__':
    unittest.main()

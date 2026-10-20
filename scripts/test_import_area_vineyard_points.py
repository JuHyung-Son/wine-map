import copy
import json
from pathlib import Path
import unittest
from import_area_vineyard_points import apply

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text())


class AreaVineyardPointsTest(unittest.TestCase):
    def test_complete_candidate_cohort_and_preservation(self):
        report = read('docs/us-vineyard-area-estimates-2026-10-20.json')
        cat, geo = read('content/us-vineyards.json'), read('content/us-vineyard-geography.geojson')
        ids = {r['id'] for r in report['vineyards']}
        self.assertEqual(len(ids), 22)
        self.assertEqual(report['unlocated'], ['named-silver-belt-vineyard'])
        self.assertEqual(sum(len(r['locations']) for r in report['vineyards']), 23)
        features = {f['properties']['id']: f for f in geo['features']}
        for row in report['vineyards']:
            entry = next(c for c in cat if c['id'] == row['id'])
            self.assertEqual(entry['geometry_ids'], [p['geometry_id'] for p in row['locations']])
            for p in row['locations']:
                f = features[p['geometry_id']]
                self.assertEqual(f['geometry'], {'type': 'Point', 'coordinates': p['lonlat']})
                self.assertEqual(f['properties']['location_method'], 'area-estimate')
                self.assertEqual(f['properties']['uncertainty_m'], p['uncertainty_m'])
                self.assertTrue(f['properties']['approx'])
                self.assertEqual(f['properties']['source_url'], p['source_url'])
                self.assertEqual(f['properties']['area_basis'], p['area_basis'])
                self.assertEqual(f['properties']['candidate_apns'], p['candidate_apns'])
        self.assertFalse(next(c for c in cat if c['id'] == report['unlocated'][0]).get('geometry_ids'))
        original_cat, original_geo = copy.deepcopy(cat), copy.deepcopy(geo)
        apply(cat, geo, report)
        self.assertEqual(cat, original_cat)
        self.assertEqual(geo, original_geo)
        # Identified positions are not replaced by lower-confidence candidate centres.
        bad = copy.deepcopy(report)
        bad['vineyards'][0]['id'] = 'named-jessie-vineyard'
        bad['vineyards'][0]['name'] = 'Jessie Vineyard'
        with self.assertRaises(ValueError):
            apply(cat, geo, bad)

    def test_invalid_radius_is_not_silently_clamped(self):
        report = read('docs/us-vineyard-area-estimates-2026-10-20.json')
        report['vineyards'][0]['locations'][0]['uncertainty_m'] = 10001
        with self.assertRaises(ValueError):
            apply(read('content/us-vineyards.json'), read('content/us-vineyard-geography.geojson'), report)

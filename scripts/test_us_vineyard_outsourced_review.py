"""Guard selective acceptance of the 27-vineyard contractor delivery."""
import hashlib
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / name).read_text())


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()


class OutsourcedReviewTest(unittest.TestCase):
    def test_only_reviewed_points_are_imported_and_existing_data_preserved(self):
        audit = read('docs/us-vineyard-outsourced-review-2026-10-20.json')
        catalog = read('content/us-vineyards.json')
        geo = read('content/us-vineyard-geography.geojson')
        registry = {r['id']: r for r in read('docs/us-vineyard-registration-2026-10-20.json')['vineyards']}
        corrections = [e for e in read('docs/us-vineyard-google-recheck-2026-10-26.json')['entries'] if e['status'] == 'corrected-google-place']
        previous_catalog = {e['catalog_id']: e['before_catalog'] for e in corrections}
        previous_features = {e['geometry_id']: e['before_feature'] for e in corrections}
        catalog = [previous_catalog.get(c['id'], c) for c in catalog]
        geo['features'] = [previous_features.get(f['properties']['id'], f) for f in geo['features']]
        later = read('docs/us-vineyard-area-estimates-2026-10-20.json')
        # Review is a historical snapshot; restore only explicitly approved later candidates.
        prior = {e['id']: e for e in later['prior_catalog_entries']}
        catalog = [prior.get(c['id'], c) for c in catalog]
        geo['features'] = [f for f in geo['features'] if f['properties'].get('location_method') != 'area-estimate']
        accepted = {e['id']: e for e in audit['entries'] if e['decision'] == 'accepted-estimated'}
        self.assertEqual(len(audit['entries']), 27)
        self.assertEqual(len({e['id'] for e in audit['entries']}), 27)
        self.assertEqual(set(accepted), {'named-element-28', 'named-quicksilver-vineyard', 'named-branding-iron-vineyard', 'named-kistler-vineyard'})
        self.assertEqual(len(accepted), audit['accepted_estimated_points'])
        self.assertEqual(27 - len(accepted), audit['remaining_unlocated'])
        self.assertEqual(audit['imported_boundaries'], 0)
        features = {f['properties']['id']: f for f in geo['features']}
        by_id = {c['id']: c for c in catalog}
        added_geometry = set()
        for e in audit['entries']:
            with self.subTest(vineyard=e['id']):
                ids = by_id[e['id']].get('geometry_ids', [])
                if e['id'] in accepted:
                    r = e['registration']
                    self.assertEqual(registry[e['id']], r)
                    self.assertEqual(ids, ['registered-' + e['id'].removeprefix('named-')])
                    f = features[ids[0]]
                    self.assertEqual(f['geometry'], {'type': 'Point', 'coordinates': r['lonlat']})
                    self.assertTrue(f['properties']['approx'])
                    self.assertEqual(f['properties']['location_method'], 'map-registration')
                    self.assertEqual(f['properties']['uncertainty_m'], r['uncertainty_m'])
                    added_geometry.update(ids)
                else:
                    self.assertFalse(ids)
                    self.assertNotIn(e['id'], registry)
        self.assertEqual(digest(sorted([c for c in catalog if c['id'] not in accepted], key=lambda c: c['id'])), audit['prior_unmodified_catalog_sha256'])
        self.assertEqual(digest(sorted([f for f in geo['features'] if f['properties']['id'] not in added_geometry], key=lambda f: f['properties']['id'])), audit['prior_unmodified_geometry_sha256'])

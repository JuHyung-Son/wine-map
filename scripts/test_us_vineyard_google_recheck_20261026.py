"""Google place names alone must not move vineyard points or erase uncertainty."""
import collections
import copy
import hashlib
import json
import re
import unittest
from pathlib import Path

from import_registered_vineyard_points import apply

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text())


class GoogleRecheckOctober26Test(unittest.TestCase):
    def test_complete_scope_and_only_evidenced_changes(self):
        audit = read('docs/us-vineyard-google-recheck-2026-10-26.json')
        geography = read('content/us-vineyard-geography.geojson')
        features = {f['properties']['id']: f for f in geography['features']}
        registry = {v['id']: v for v in read('docs/us-vineyard-registration-2026-10-20.json')['vineyards']}
        targets = {gid for gid, f in features.items() if f['geometry']['type'] == 'Point'
                   and f['properties']['region'] in ['napa', 'sonoma'] and f['properties'].get('approx')}
        self.assertEqual(len(audit['entries']), audit['target_count'])
        self.assertEqual({e['geometry_id'] for e in audit['entries']}, targets)
        self.assertEqual(dict(collections.Counter(e['status'] for e in audit['entries'])), audit['result_counts'])
        self.assertFalse(audit['all_locations_resolved'])
        for entry in audit['entries']:
            with self.subTest(name=entry['name']):
                feature = features[entry['geometry_id']]
                props = feature['properties']
                self.assertTrue(entry['google_reviews'])
                if entry['status'] != 'corrected-google-place':
                    digest = hashlib.sha256(json.dumps(feature, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()
                    self.assertEqual(digest, entry['before_feature_sha256'])
                    continue
                row = entry['after_registration']
                self.assertEqual(registry[entry['catalog_id']], row)
                self.assertEqual(props['source'], 'google-maps')
                self.assertEqual(props['location_method'], 'google-maps')
                self.assertEqual(props['accessed'], '2026-10-26')
                self.assertTrue(props['approx'])
                self.assertEqual(props['uncertainty_m'], entry['before_registration']['uncertainty_m'])
                match = re.search(r'!3d(-?[\d.]+)!4d(-?[\d.]+)', props['source_url'])
                self.assertIsNotNone(match)
                self.assertEqual(feature['geometry']['coordinates'], [float(match[2]), float(match[1])])
                self.assertIn(entry['before_registration']['source_url'], props['reference_sources'])
                self.assertTrue(entry['identity_basis'])

    def test_corrected_registrations_reimport_without_losing_dates(self):
        audit = read('docs/us-vineyard-google-recheck-2026-10-26.json')
        catalog = read('content/us-vineyards.json')
        geography = read('content/us-vineyard-geography.geojson')
        before = copy.deepcopy((catalog, geography))
        apply(catalog, geography, {'accessed': '2026-10-20', 'vineyards': [
            e['after_registration'] for e in audit['entries'] if e['status'] == 'corrected-google-place']})
        self.assertEqual((catalog, geography), before)

"""Keep review dispositions honest: inconclusive Google results cannot rewrite old points."""
import collections
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class GoogleRecheckTest(unittest.TestCase):
    def test_all_original_estimates_have_consistent_dispositions(self):
        audit = json.loads((ROOT / 'docs/us-vineyard-google-recheck-2026-10-20.json').read_text())
        registry = json.loads((ROOT / 'docs/us-vineyard-registration-2026-10-20.json').read_text())
        current = {v['id']: v for v in registry['vineyards']}
        # Compare the historical audit to the state before the later reviewed corrections.
        later = json.loads((ROOT / 'docs/us-vineyard-google-recheck-2026-10-26.json').read_text())
        current.update({e['catalog_id']: e['before_registration'] for e in later['entries'] if e['status'] == 'corrected-google-place'})
        self.assertEqual(len(audit['entries']), audit['initial_target_count'])
        self.assertEqual(len({e['id'] for e in audit['entries']}), 100)
        self.assertEqual(dict(collections.Counter(e['status'] for e in audit['entries'])), audit['result_counts'])
        for entry in audit['entries']:
            with self.subTest(name=entry['name']):
                self.assertTrue(entry['google_review'])
                if entry['status'] == 'corrected-google-place':
                    self.assertEqual(current[entry['id']], entry['after'])
                    self.assertEqual(entry['after']['location_method'], 'google-maps')
                    self.assertIn(entry['before']['source_url'], entry['after']['reference_sources'])
                else:
                    self.assertEqual(current[entry['id']], entry['before'])
                    self.assertIn('retention_authorization', entry)
                    if entry['status'] == 'retained-site-corroborated-google':
                        self.assertLessEqual(entry['google_site_evidence']['separation_m'], entry['before']['uncertainty_m'])
                    else:
                        self.assertEqual(entry['status'], 'retained-unconfirmed-google')
                        self.assertIn('Not Google-verified GPS', entry['disposition'])

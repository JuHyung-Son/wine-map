import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class UnlocatedFollowupTest(unittest.TestCase):
    def test_new_estimates_and_unresolved_entries_are_not_conflated(self):
        audit = json.loads((ROOT / 'docs/us-vineyard-unlocated-29-2026-10-20.json').read_text())
        catalog = {v['id']: v for v in json.loads((ROOT / 'content/us-vineyards.json').read_text())}
        registry = {v['id']: v for v in json.loads((ROOT / 'docs/us-vineyard-registration-2026-10-20.json').read_text())['vineyards']}
        self.assertEqual(len(audit['entries']), 29)
        self.assertEqual(len({e['id'] for e in audit['entries']}), 29)
        located = [e for e in audit['entries'] if e['status'] == 'located-estimated']
        self.assertEqual(len(located), audit['newly_located'])
        self.assertEqual(29 - len(located), audit['remaining_unlocated'])
        # The 29-entry audit is a historical snapshot; later accepted points have their own review.
        later = {e['id'] for e in json.loads((ROOT / 'docs/us-vineyard-outsourced-review-2026-10-20.json').read_text())['entries'] if e['decision'] == 'accepted-estimated'}
        areas = {e['id'] for e in json.loads((ROOT / 'docs/us-vineyard-area-estimates-2026-10-20.json').read_text())['vineyards']}
        for entry in audit['entries']:
            with self.subTest(name=entry['name']):
                if entry['status'] == 'located-estimated':
                    self.assertEqual(entry['registration'], registry[entry['id']])
                    self.assertEqual(registry[entry['id']]['uncertainty_m'], 250)
                    self.assertEqual(catalog[entry['id']]['geometry_ids'], ['registered-' + entry['id'].removeprefix('named-')])
                    self.assertIn('socogis.sonomacounty.ca.gov/', entry['registration']['source_url'])
                else:
                    self.assertEqual(entry['status'], 'unlocated')
                    if entry['id'] in later:
                        self.assertTrue(catalog[entry['id']].get('geometry_ids'))
                        self.assertIn(entry['id'], registry)
                    elif entry['id'] in areas:
                        self.assertTrue(catalog[entry['id']].get('geometry_ids'))
                        self.assertNotIn(entry['id'], registry)
                    else:
                        self.assertFalse(catalog[entry['id']].get('geometry_ids'))
                        self.assertNotIn(entry['id'], registry)

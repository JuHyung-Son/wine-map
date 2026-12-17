import copy
import json
import unittest
from pathlib import Path
from import_burgundy_directory import reconcile

ROOT = Path(__file__).resolve().parents[1]

class BurgundyDirectoryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inventory = json.loads((ROOT/'docs/burgundy-directory-2026-11-07.json').read_text())
        cls.producers = json.loads((ROOT/'content/producers.json').read_text())

    def test_all_source_ids_accounted_for_and_no_invented_wines(self):
        rows = self.inventory['records']
        self.assertEqual(len(rows), 1344)
        self.assertEqual(len({r['source_id'] for r in rows}), 1344)
        by_id = {p['id']: p for p in self.producers}
        for r in rows:
            if r['decision'] == 'exclude':
                self.assertTrue(r['reason'])
                self.assertNotIn('producer_id', r)
                continue
            p = by_id[r['producer_id']]
            self.assertIn(r['source_url'], p['sources'])
            if 'new_producer' in r:
                self.assertEqual(r['new_producer']['wines'], [])
                for wine in p['wines']:
                    self.assertEqual(wine['source_type'], 'official')
                    self.assertTrue(wine['source_url'].startswith(('https://', 'http://')))
                    self.assertNotIn(wine['source_url'], r['new_producer']['sources'])
                self.assertEqual(p['source_type'], 'official')
                if p['lonlat']:
                    self.assertEqual(p['coord_src'], 'official-directory')
                    self.assertTrue(p['coord_evidence'].startswith('https://www.vins-bourgogne.fr/'))

    def test_idempotent(self):
        after, added = reconcile(self.producers, self.inventory)
        self.assertEqual(added, [])
        self.assertEqual(after, self.producers)

    def test_homonyms_and_group_websites_do_not_merge_estates(self):
        rows = {r['source_id']:r for r in self.inventory['records']}
        self.assertNotEqual(rows['B0011BOU000000HT']['producer_id'], 'chateau-de-la-tour')
        self.assertNotEqual(rows['B0011BOU000000UR']['producer_id'], 'chateau-de-chamirey')
        self.assertNotEqual(rows['VINBOU0000200751']['producer_id'], rows['VINBOU0000200004']['producer_id'])
        self.assertEqual(rows['VINBFC000V507JNK']['producer_id'], 'la-chablisienne')
        self.assertEqual(rows['VINBOU0000200166']['producer_id'], 'millebuis-vignerons-de-buxy')
        self.assertEqual(rows['VINBFC000V52RTAW']['decision'], 'exclude')

    def test_duplicate_source_id_rejected(self):
        inventory = copy.deepcopy(self.inventory)
        inventory['records'].append(copy.deepcopy(inventory['records'][0]))
        with self.assertRaises(AssertionError):
            reconcile(self.producers, inventory)

    def test_directory_only_record_preserves_unknown_fields(self):
        row = next(r for r in self.inventory['records'] if r['source_id'] == 'VINBOU000V50EXTZ')
        self.assertEqual(row['decision'], 'include')
        p = row['new_producer']
        self.assertEqual(p['name'], 'Domaine Guyard Alain')
        self.assertEqual(p['site'], '')
        self.assertIsNone(p['lonlat'])
        self.assertNotIn('address', p)
        self.assertEqual(p['wines'], [])

    def test_new_profile_has_three_languages(self):
        for r in self.inventory['records']:
            if 'new_producer' not in r:
                continue
            text = r['new_producer']['profile']['text_ko']
            for lang in ['en', 'ja']:
                catalog = json.loads((ROOT/f'web/src/locales/{lang}.json').read_text())
                self.assertIn(text, catalog)
                self.assertTrue(catalog[text])

if __name__ == '__main__':
    unittest.main()

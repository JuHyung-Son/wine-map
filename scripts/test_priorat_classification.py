import json
import unittest
from pathlib import Path
from collect_priorat_classification import match_codes

class ClassificationTests(unittest.TestCase):
    def test_exact_only(self):
        f={'properties':{'name':'CO055'}}
        matched,missing,ambiguous=match_codes(['CO55'],[f])
        self.assertEqual((matched,missing,ambiguous),([],['CO55'],[]))
    def test_ambiguity_and_duplicate(self):
        f={'properties':{'name':'AA001'}}
        self.assertEqual(match_codes(['AA001'],[f,f])[2],['AA001'])
        with self.assertRaises(ValueError):match_codes(['AA001','AA001'],[f])
    def test_collected_outputs(self):
        d=json.loads(Path('docs/priorat-classification-research-2026-10-21.json').read_text())
        self.assertEqual(len(d['levels']),5)
        self.assertEqual(len(d['vineyards']),6)
        self.assertEqual(sum(len(v['registry_codes']) for v in d['vineyards']),92)
        self.assertEqual(sum(len(v['missing_codes']) for v in d['vineyards']),4)
        fs=json.loads(Path(d['geometry_file']).read_text())['features']
        self.assertEqual(len(fs),88)
        self.assertEqual(len({(f['properties']['vineyard_id'],f['properties']['registry_code']) for f in fs}),88)
        self.assertTrue(all(not v['current_certification_verified'] for v in d['vineyards']))
        for f in fs:self.assertEqual(f['properties']['registry_date'],'2022-06-01')
        for r in d['level_1']['requests']:
            self.assertTrue(Path(r['file']).read_bytes().startswith(b'\x89PNG'))

if __name__=='__main__':unittest.main()

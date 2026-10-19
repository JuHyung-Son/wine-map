import copy
import unittest
from fetch_sonoma_avas import CATALOG, merge

def fixture():
 return {'features':[{'properties':{'Name':name,'Status':'Established','CFR_Section':'27 CFR '+cfr},'geometry':{'type':'Polygon','coordinates':[[[-123,38],[-122,38],[-122,39],[-123,38]]]}} for name,cfr in CATALOG.items()]}
class SonomaTests(unittest.TestCase):
 def test_shared_identity_and_duplicate_source(self):
  raw=fixture();raw['features'].append(copy.deepcopy(raw['features'][-1]))
  base={'features':[{'id':'ava-9-32','properties':{'region':'napa'}}],'provenance':{}}
  out=merge(base,raw)
  self.assertEqual(len(out['features']),19)
  self.assertEqual(out['features'][0]['properties']['regions'],['napa','sonoma'])
  self.assertEqual(len(merge(out,raw)['features']),19)
 def test_missing_or_conflicting_data_rejected(self):
  raw=fixture();raw['features'].pop()
  with self.assertRaises(ValueError):merge({'features':[],'provenance':{}},raw)
  raw=fixture();other=copy.deepcopy(raw['features'][0]);other['geometry']['coordinates'][0][1][0]=-122.5;raw['features'].append(other)
  with self.assertRaises(ValueError):merge({'features':[],'provenance':{}},raw)
if __name__=='__main__':unittest.main()

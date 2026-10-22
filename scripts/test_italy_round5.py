# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
import hashlib,json,unittest
from pathlib import Path
from shapely.geometry import shape

def read(p):return json.loads(Path(p).read_text())
class RoundFive(unittest.TestCase):
 def test_exact_approved_changes_and_provenance(self):
  r=read('docs/italy-round5-import-report.json')
  for p,want in r['after_file_sha256'].items():self.assertEqual(hashlib.sha256(Path(p).read_bytes()).hexdigest(),want,p)
  self.assertEqual(len(r['before_records']['producers']),1)
  self.assertEqual(len(r['before_records']['vineyards']),2)
  self.assertEqual(len(r['added_geography_ids']),2)
  ps=read('content/producers.json');p=next(p for p in ps if p['id']=='it-chianti-catalog-giacomo-grassi')
  self.assertEqual(p['lonlat'],[11.3815581,43.6029227]);self.assertEqual(p['coordinate_kind'],'official_contact_address_point')
  features=read('content/us-vineyard-geography.geojson')['features']
  for gid in r['added_geography_ids']:
   f=next(f for f in features if f['properties']['id']==gid);self.assertTrue(shape(f['geometry']).is_valid)
   self.assertTrue(f['properties']['approx']);self.assertEqual(f['properties']['region'],'chianti-classico');self.assertTrue(f['properties']['error_note'])
  doc=read('web/public/data/etna-doc-reference.geojson');f=doc['features'][0]
  self.assertTrue(shape(f['geometry']).is_valid);self.assertTrue(f['properties']['approx']);self.assertEqual(f['properties']['max_display_zoom'],11)
  self.assertGreater(doc['provenance']['registration']['holdout_max_m'],600)
  # No invented Contrada added, no deleted Piemonte vineyard restored.
  us=read('content/origins.json')['units'];self.assertEqual(sum(bool(u['boundary']) for u in us if u['origin_id']=='etna'),18)
  self.assertFalse(any(v['region'] in ('barolo','barbaresco') for v in read('content/us-vineyards.json')))
if __name__=='__main__':unittest.main()

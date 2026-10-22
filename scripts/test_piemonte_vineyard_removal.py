"""Product data regression: Piemonte vineyards removed; other content preserved."""
import hashlib,json,unittest
from pathlib import Path

def read(p):return json.loads(Path(p).read_text())
def digest(v):return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
class PiemonteRemoval(unittest.TestCase):
 def test_product_data_and_links_removed(self):
  report=read('docs/piemonte-vineyard-removal-report.json')
  vs=read('content/us-vineyards.json');fs=read('content/us-vineyard-geography.geojson')['features'];ps=read('content/producers.json')
  for v in vs:self.assertNotIn(v['region'],['barolo','barbaresco'])
  for f in fs:self.assertNotIn(f['properties']['region'],['barolo','barbaresco'])
  for file in report['removed_osm_files']:self.assertFalse(Path(file).exists(),file)
  ids={v['id'] for v in vs}
  for p in ps:
   for w in p.get('wines',[]):
    for ref in w.get('vineyards',[]):
     if ref.startswith('vineyard:named-'):self.assertIn(ref.removeprefix('vineyard:'),ids)
  self.assertEqual(report['counts']['catalog_removed'],95)
  self.assertEqual(report['counts']['parcel_geometries_removed'],613)
  self.assertEqual(report['counts']['osm_geometries_removed'],4464)
  self.assertEqual(len(ps),report['counts']['producers_preserved'])
  self.assertEqual(sum(len(p.get('wines',[])) for p in ps),report['counts']['wines_preserved'])
  later=read('docs/italy-round5-import-report.json')
  for kind,records in [('vineyards',vs),('geography',fs),('producers',ps)]:
   if kind=='geography':historical=[r for r in records if r['properties']['id'] not in later['added_geography_ids']]
   else:historical=[later['before_records'][kind].get(r['id'],r) for r in records]
   self.assertEqual(digest(historical),report['retained_records'][kind])
  for path,want in report['preserved_files'].items():self.assertEqual(later['before_file_sha256'].get(path,hashlib.sha256(Path(path).read_bytes()).hexdigest()),want,path)
if __name__=='__main__':unittest.main()

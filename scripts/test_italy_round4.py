# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
import hashlib
import json
import unittest
from pathlib import Path
from shapely.geometry import shape

def read(path):return json.loads(Path(path).read_text())
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False).encode()).hexdigest()

class NonEtnaLocations(unittest.TestCase):
 def setUp(self):
  self.report=read('docs/italy-round4-import-report.json')
  self.producers={p['id']:p for p in read('content/producers.json')}
  self.vineyards={v['id']:v for v in read('content/us-vineyards.json')}
  self.features={f['properties']['id']:f for f in read('content/us-vineyard-geography.geojson')['features']}
 def test_exact_existing_scope_and_evidenced_coordinates(self):
  r=self.report
  self.assertEqual(r['counts']['producer_targets'],52)
  self.assertEqual(r['counts']['vineyard_targets'],35)
  self.assertEqual(r['counts']['producer_locations_added'],41)
  self.assertEqual(len(r['held_producers']),11)
  for x in r['producers']:
   p=self.producers[x['id']];self.assertNotEqual(p['region'],'etna')
   self.assertEqual(p['lonlat'],x['lonlat']);self.assertEqual(p['coord_evidence'],x['coord_evidence'])
   self.assertTrue(x['identity_evidence']);self.assertEqual(x['status'],'verified')
  later=read('docs/italy-round5-import-report.json')
  for x in r['held_producers']:self.assertIsNone(later['before_records']['producers'].get(x['id'],self.producers[x['id']]).get('lonlat'))
 def test_reference_polygons_are_not_current_legal_or_ownership_boundaries(self):
  self.assertEqual(self.report['counts']['reference_geometries_added'],20)
  for x in self.report['vineyards']:
   v=self.vineyards[x['id']];f=self.features[x['geometry_id']];p=f['properties'];g=shape(f['geometry'])
   self.assertEqual(v['geometry_ids'],[x['geometry_id']]);self.assertTrue(g.is_valid and not g.is_empty)
   self.assertIn(g.geom_type,['Point','Polygon','MultiPolygon']);self.assertEqual(p['region'],'chianti-classico')
   self.assertTrue(p['approx']);self.assertEqual(p['meaning'],'georeferenced_vineyard_reference')
   self.assertEqual(p['location_method'],'map-registration');self.assertTrue(p['source_snapshot']);self.assertTrue(p['reference_sources'])
   self.assertGreater(p['uncertainty_m'],0);self.assertTrue('참고' in v['note'] or '추정 대표점' in v['note']);self.assertIn('소유 경계가 아닙니다',v['note'])
  self.assertEqual(self.report['counts']['vineyard_reference_polygons_added'],16)
  self.assertEqual(self.report['counts']['vineyard_reference_points_added'],4)
  self.assertEqual(self.report['counts']['vineyards_without_boundary'],19)
  for name in ['santa-maria','mandorli']:
   self.assertIn('Colli Senesi',self.vineyards['named-it-vineyard-felsina-'+name]['note'])
  self.assertFalse(self.vineyards['named-it-vineyard-felsina-casale']['geometry_ids'])
 def test_etna_and_every_unapproved_record_are_unchanged(self):
  removal=read('docs/piemonte-vineyard-removal-report.json')
  later=read('docs/italy-round5-import-report.json')
  for kind,records in [('producers',self.producers),('vineyards',self.vineyards)]:
   changed={x['id'] for x in self.report[kind]}
   hashes={k:digest(later['before_records'][kind].get(k,v)) for k,v in records.items() if k not in changed}
   # Reconcile the later approved deletion against the historical round-four baseline.
   if kind=='vineyards':hashes.update(removal['removed_record_hashes']['vineyards'])
   else:
    for k,v in removal['changed_producers'].items():
     self.assertEqual(digest(records[k]),v['after_hash'])
     if k not in changed:hashes[k]=v['before_hash']
   self.assertEqual(digest(hashes),self.report['protected_records'][kind])
  changed={x['geometry_id'] for x in self.report['vineyards']}
  hashes={k:digest(v) for k,v in self.features.items() if k not in changed and k not in later['added_geography_ids']}
  hashes.update(removal['removed_record_hashes']['geography'])
  self.assertEqual(digest(hashes),self.report['protected_records']['geography'])
  for path,want in self.report['protected_files'].items():self.assertEqual(later['before_file_sha256'].get(path,hashlib.sha256(Path(path).read_bytes()).hexdigest()),want)

if __name__=='__main__':unittest.main()

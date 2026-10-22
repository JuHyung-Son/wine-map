# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
import json, unittest
from pathlib import Path
from shapely.geometry import shape,Point
read=lambda p:json.loads(Path(p).read_text())
class Round3(unittest.TestCase):
 def test_every_new_product_and_location_is_applied_once(self):
  r=read('docs/italy-round3-import-report.json');ps={p['id']:p for p in read('content/producers.json')}
  self.assertEqual({k:r['counts'][k] for k in ('coordinates','wines','additional_etna_reference_areas')},dict(coordinates=82,wines=149,additional_etna_reference_areas=2))
  for x in r['coordinates']:
   p=ps[x.get('producer_id',x.get('id'))];self.assertEqual(p['lonlat'],x['lonlat']);self.assertTrue(p['coord_evidence'].startswith('https://'))
  resolved={x['id']:x for x in read('docs/italy-round4-import-report.json')['producers']}
  for x in r['held_coordinates']:
   self.assertEqual(resolved[x['id']]['status'],'verified');self.assertEqual(ps[x['id']]['lonlat'],resolved[x['id']]['lonlat'])
  for x in r['wines']:
   ws=[w for w in ps[x['producer_id']]['wines'] if w['id']==x['id']];self.assertEqual(len(ws),1);self.assertEqual(ws[0]['appellation'],x['appellation']);self.assertEqual(ws[0]['source_url'],x['source_url'])
 def test_new_etna_references_keep_counterevidence(self):
  report=read('docs/italy-round3-import-report.json');units={u['id']:u for u in read('content/origins.json')['units']}
  geo={f['properties']['id']:shape(f['geometry']) for f in read('web/public/data/etna-contrada-reference.geojson')['features'] if f['geometry']['type']!='Point'}
  for p in report['etna_reference_candidates']:
   if p['name']=='Passo Chianche':self.assertIn('94.1178%',p['sheet_caveat'])
   else:self.assertGreater(p['sampled_max_sheet_departure_m'],150)
   self.assertIn('충족하지 못',units[p['id']]['boundary']['note']);self.assertTrue(units[p['id']]['boundary']['approx'])
   for label in p['official_name_parts']:self.assertTrue(geo[p['id']].covers(Point(label['coordinates'])))
if __name__=='__main__':unittest.main()

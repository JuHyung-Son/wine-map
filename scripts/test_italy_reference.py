# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
import json,unittest
from pathlib import Path
from shapely.geometry import shape

def read(p):return json.loads(Path(p).read_text())
class ReferenceBoundaries(unittest.TestCase):
 def test_geometry_identity_and_provenance(self):
  catalog=read('content/origins.json');units={u['id']:u for u in catalog['units']}
  for file,count in [('piemonte-mga',236),('italy-geographical-units',11),('etna-contrada-reference',18)]:
   features=[f for f in read('web/public/data/'+file+'.geojson')['features'] if f['properties'].get('meaning')!='municipal_production_context'];areas={f['properties']['id']:f for f in features if f['geometry']['type']!='Point'}
   self.assertEqual(len(areas),count);self.assertEqual(len(features),count*2)
   for id,f in areas.items():
    g=shape(f['geometry']);self.assertTrue(g.is_valid);self.assertFalse(g.is_empty)
    u=units[id];b=u['boundary'];self.assertEqual(b['url'],'/data/'+file+'.geojson');self.assertEqual(b['meaning'],'geographical_unit')
    self.assertEqual(list(g.bounds),b['bbox']);self.assertEqual(f['properties']['name'],u['name'])
    if file!='italy-geographical-units' or f['properties'].get('approx'):
     self.assertTrue(b['approx']);self.assertEqual(b['license'],'not-specified')
    if file=='etna-contrada-reference':
     self.assertEqual(b['source']['type'],'secondary')
     if 'source_properties' in f['properties']:self.assertFalse(f['properties']['source_properties']['partial'])
     else:self.assertEqual(f['properties']['meaning'],'georeferenced_promotional_reference');self.assertEqual(f['properties']['source_page'],2)
    label=next(p for p in features if p['properties']['id']==id and p['geometry']['type']=='Point')
    self.assertTrue(g.covers(shape(label['geometry'])))
  municipal=[u for u in units.values() if u['origin_id']=='barolo' and u['name'].startswith('del comune di')]
  self.assertEqual(len(municipal),11);self.assertTrue(all(u['boundary'] is None for u in municipal))
 def test_municipal_context_does_not_replace_mga(self):
  units=[u for u in read('content/origins.json')['units'] if u.get('context_boundary')];self.assertEqual(len(units),11)
  fs=read('web/public/data/piemonte-mga.geojson')['features'];docg=shape(read('web/public/data/barolo-boundary.geojson')['features'][0]['geometry'])
  for u in units:
   self.assertIsNone(u['boundary']);b=u['context_boundary'];self.assertEqual(b['meaning'],'municipal_production_context');self.assertTrue(b['approx']);self.assertEqual(b['license'],'CC-BY-4.0')
   f=next(f for f in fs if f['properties']['id']==u['id'] and f['geometry']['type']!='Point');g=shape(f['geometry']);self.assertTrue(g.is_valid);self.assertEqual(list(g.bounds),b['bbox']);self.assertLess(g.difference(docg).area,1e-10)
   self.assertEqual(f['properties']['max_display_zoom'],12);self.assertEqual(f['properties']['kind'],'Comune · DOCG')
  report=read('docs/piemonte-municipal-context-report.json');self.assertGreater(report['provenance']['uncovered_docg_fraction'],.01)
  roddi=next(f for f in report['features'] if f['municipality']=='Roddi');self.assertGreater(roddi['outside_docg_removed_ha'],800)
 def test_calibration_is_not_legal_precision(self):
  r=read('docs/chianti-uga-reference-report.json')
  self.assertEqual(len(r['reference_units']),6);self.assertEqual(len(r['preserved_gis_units']),5)
  for v in r['validation_on_unsimplified_reference']:
   self.assertGreater(v['fit_area_iou'],.97);self.assertLess(v['fit_boundary_hausdorff_m'],500)
  etna=[u for u in read('content/origins.json')['units'] if u['origin_id']=='etna']
  self.assertEqual(len(etna),133)
  for u in etna:self.assertTrue(u['legal_definition']['text']);self.assertEqual(u['legal_definition']['source']['type'],'official')
  self.assertEqual(len(read('docs/etna-reference-import-report.json')['excluded']),26)
 def test_pdf_reference_screen_is_not_legal_certification(self):
  r=read('docs/etna-pdf-reference-report.json');self.assertEqual(len(r['included']),9)
  self.assertEqual(len(r['excluded_pdf_numbers']),22)
  for u in r['included']:
   self.assertTrue(u['legal_text']['text'])
   if u['validation_kind']=='cadastral_sheet':self.assertGreaterEqual(u['sheet_area_inclusion'],.95);self.assertLessEqual(u['sampled_max_sheet_departure_m'],150)
   else:self.assertTrue(u['official_toponym']['location_inside']);self.assertIsNone(u['sheet_area_inclusion'])
  c=read('content/origins.json');byid={u['id']:u for u in c['units']}
  for u in r['included']:
   b=byid[u['id']]['boundary'];self.assertTrue(b['approx']);self.assertEqual(b['source']['type'],'secondary');self.assertEqual(b['license'],'not-specified')
if __name__=='__main__':unittest.main()

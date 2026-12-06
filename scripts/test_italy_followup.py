# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.1.2"]
# ///
"""Offline checks for the evidence-backed follow-up import."""
import collections,json,unittest
from pathlib import Path
from shapely.geometry import shape

def read(p):return json.loads(Path(p).read_text())
class Followup(unittest.TestCase):
 def test_legal_geometry_and_coverage(self):
  c=read('content/origins.json');origins={o['id']:o for o in c['origins']}
  self.assertEqual(len(origins),8);self.assertEqual(len({u['id'] for u in c['units']}),391)
  self.assertEqual([o['id'] for o in c['origins'] if o['boundary']],['barolo','barbaresco','chianti-classico','etna'])
  area=shape(read('web/public/data/chianti-classico-boundary.geojson')['features'][0]['geometry']);self.assertTrue(area.is_valid)
  fc=read('web/public/data/italy-geographical-units.geojson');polys=[f for f in fc['features'] if f['geometry']['type']!='Point']
  self.assertEqual(len(polys),11)
  polys=[f for f in polys if not f['properties'].get('approx')];self.assertEqual(len(polys),5)
  for f in polys:
   g=shape(f['geometry']);self.assertTrue(g.is_valid);self.assertLess(g.difference(area).area,1e-9)
   u=next(u for u in c['units'] if u['id']==f['properties']['id']);self.assertEqual(u['boundary']['meaning'],'geographical_unit')
  for region in ['barolo','barbaresco']:
   fs=read(f'web/public/data/{region}-municipalities.geojson')['features'];self.assertEqual(len(fs),6)
   for f in fs:self.assertTrue(shape(f['geometry']).is_valid);self.assertEqual(f['properties']['coverage'],'partial_origin_only')
 def test_piemonte_production_zones_are_not_mga_or_commune_substitutes(self):
  c=read('content/origins.json')
  for region in ['barolo','barbaresco']:
   origin=next(o for o in c['origins'] if o['id']==region)
   boundary=origin['boundary'];self.assertEqual(boundary['meaning'],'appellation')
   self.assertEqual(boundary['license'],'CC-BY-4.0');self.assertFalse(boundary['approx'])
   fc=read('web/public'+boundary['url']);self.assertEqual(len(fc['features']),1)
   g=shape(fc['features'][0]['geometry']);self.assertTrue(g.is_valid)
   self.assertEqual(list(g.bounds),boundary['bbox']);self.assertEqual(fc['provenance']['source_crs'],'EPSG:32632')
   self.assertEqual(fc['features'][0]['properties']['designation'],'DOCG')
   units=[u for u in c['units'] if u['origin_id']==region]
   self.assertEqual(sum(bool(u['boundary']) for u in units),170 if region=='barolo' else 66)
   self.assertTrue(all(u['boundary'] is None for u in units if u['name'].startswith('del comune di')))
 def test_wine_and_vineyard_identity(self):
  ps=[p for p in read('content/producers.json') if p['region'] in ('barolo','barbaresco','chianti-classico','etna')];ws=[w for p in ps for w in p['wines']];vs={v['id']:v for v in read('content/us-vineyards.json')}
  self.assertEqual(len(ps),658);self.assertEqual(len(ws),1532);self.assertEqual(len({w['id'] for w in ws}),len(ws));self.assertEqual(sum(bool(p.get('lonlat')) for p in ps),589)
  self.assertEqual(sum(not w.get('appellation') for w in ws),21)
  geometry={f['properties']['id']:f for f in read('content/us-vineyard-geography.geojson')['features']}
  self.assertFalse(any(v['region'] in ('barolo','barbaresco') for v in vs.values()))
  for p in ps:
   for w in p['wines']:
    if not w.get('appellation'):self.assertIn('원산지 표기는',w['note'])
    for ref in w.get('vineyards',[]):
     v=vs[ref.removeprefix('vineyard:')];self.assertEqual(v['region'],p['region']);self.assertTrue(v['source_url'].startswith('https://'))
     for g in v.get('geometry_ids',[]):
      self.assertIn(g,geometry);self.assertEqual(geometry[g]['properties']['region'],v['region'])
  self.assertNotIn('fattorialefonti',next(p for p in ps if p['id']=='etna-directory-le-fonti')['site'])
  for pid in ['etna-directory-etnella','etna-directory-benanti','etna-producer-frank-cornelissen']:
   self.assertTrue(next(p for p in ps if p['id']==pid)['lonlat'])
  for pid in ['etna-directory-scilio','etna-directory-biondi']:
   producer=next(p for p in ps if p['id']==pid)
   self.assertTrue(producer['lonlat']);self.assertTrue(producer['coord_evidence'].startswith('https://www.google.com/maps'))
if __name__=='__main__':unittest.main()

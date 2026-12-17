import json
import unittest
from pathlib import Path
from import_burgundy_produced import match, parse_page, place_keys

ROOT = Path(__file__).resolve().parents[1]

PAGE = '''<h3>Liste des appellations produites par le domaine</h3></a></li></ul>
<div class="tab-content wines-lists"><div role="tabpanel" class="tab-pane fade in active" id="appellations"><ul>
<li><a href="/x" title="CHAMBOLLE-MUSIGNY 1ER CRU - Les Gruenchers (vin rouge)">x</a></li>
<li><a href="/y" title="BOURGOGNE CÔTE D&#039;OR (vin rouge)">y</a></li>
</ul></div></div><ul><li><a title="Nos voisins (not a wine)">z</a></li></ul>'''

ENTRIES = [
    {'id': 'chambolle-musigny-premier-cru-les-gruenchers', 'name': 'Les Gruenchers', 'official': 'Chambolle-Musigny premier cru Les Gruenchers',
     'app': 'Chambolle-Musigny', 'climat': 'Les Gruenchers', 'grade': 'premier', 'kind': 'denom'},
    {'id': 'morey-saint-denis-premier-cru-les-gruenchers', 'name': 'Les Gruenchers', 'official': 'Morey-Saint-Denis premier cru Les Gruenchers',
     'app': 'Morey-Saint-Denis', 'climat': 'Les Gruenchers', 'grade': 'premier', 'kind': 'denom'},
    {'id': 'bourgogne-cote-d-or', 'name': "Bourgogne Côte d'Or", 'official': "Bourgogne Côte d'Or", 'app': 'Bourgogne', 'grade': 'regional', 'kind': 'denom'},
    {'id': 'coteaux-bourguignons', 'name': 'Coteaux Bourguignons', 'official': 'Coteaux Bourguignons ou Bourgogne grand ordinaire ou Bourgogne ordinaire',
     'app': 'Coteaux Bourguignons', 'grade': 'regional', 'kind': 'app'},
    {'id': 'clos-de-vougeot', 'name': 'Clos de Vougeot', 'official': 'Clos de Vougeot ou Clos Vougeot', 'app': 'Clos de Vougeot ou Clos Vougeot',
     'grade': 'grand', 'kind': 'app', 'aliases': ['Clos Vougeot']},
]


class ProducedTest(unittest.TestCase):
    def test_parses_only_the_appellation_list(self):
        self.assertEqual(parse_page(PAGE), [('CHAMBOLLE-MUSIGNY 1ER CRU - Les Gruenchers', 'vin rouge'), ("BOURGOGNE CÔTE D'OR", 'vin rouge')])
        self.assertIsNone(parse_page('<html>no list</html>'))

    def test_links_a_label_only_to_one_named_place(self):
        keys = place_keys(ENTRIES)
        self.assertEqual(match('CHAMBOLLE-MUSIGNY 1ER CRU - Les Gruenchers', keys)[0], 'climat:chambolle-musigny-premier-cru-les-gruenchers')
        self.assertEqual(match("BOURGOGNE CÔTE D'OR", keys)[0], 'climat:bourgogne-cote-d-or')
        self.assertEqual(match('CLOS VOUGEOT', keys)[0], 'climat:clos-de-vougeot')
        # a bare premier cru climat name is shared by villages; never guessed
        self.assertEqual(match('Les Gruenchers', keys), (None, 'no map place'))
        self.assertEqual(match('COTEAUX BOURGUIGNONS / BOURGOGNE GRAND ORDINAIRE', keys)[0], 'climat:coteaux-bourguignons')
        self.assertEqual(match('BIENVENUE-BATARD-MONTRACHET', keys)[0], 'climat:bienvenues-batard-montrachet')  # reviewed spelling
        self.assertEqual(match('MÂCON-SOLUTRE', keys), (None, 'no map place'))

    def test_catalog_enrichment_preserves_imported_appellation_lists(self):
        producers = json.loads((ROOT / 'content/producers.json').read_text())
        inventory = json.loads((ROOT / 'docs/burgundy-produced-appellations-2026-11-30.json').read_text())
        by_id = {p['id']: p for p in producers}
        for row in inventory['records']:
            if row['has_wines'] or row['status'] != 'listed':
                continue
            p = by_id[row['producer_id']]
            self.assertEqual(p['region'], 'burgundy', p['id'])
            self.assertIn(p['produced']['source_url'], p['sources'])
            self.assertEqual(p['produced']['source_url'], row['source_url'])
            self.assertEqual(len(p['produced']['items']), row['items'], p['id'])


if __name__ == '__main__':
    unittest.main()

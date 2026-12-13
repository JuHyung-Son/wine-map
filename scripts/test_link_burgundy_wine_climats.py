import json
import unittest
from pathlib import Path

from link_burgundy_wine_climats import Index, match_wine

ROOT = Path(__file__).resolve().parents[1]

ENTRIES = [
    {'id': 'gevrey-chambertin', 'name': 'Gevrey-Chambertin', 'official': 'Gevrey-Chambertin', 'grade': 'village', 'kind': 'app', 'village': 'Gevrey-Chambertin'},
    {'id': 'gevrey-chambertin-premier-cru', 'name': 'Gevrey-Chambertin 1er Cru', 'official': 'Gevrey-Chambertin premier cru', 'grade': 'premier', 'kind': 'aggregate', 'village': 'Gevrey-Chambertin', 'parent': 'gevrey-chambertin'},
    {'id': 'gevrey-chambertin-premier-cru-les-cazetiers', 'name': 'Les Cazetiers', 'official': 'Gevrey-Chambertin premier cru Les Cazetiers', 'climat': 'Les Cazetiers', 'grade': 'premier', 'kind': 'denom', 'village': 'Gevrey-Chambertin', 'parent': 'gevrey-chambertin-premier-cru'},
    {'id': 'gevrey-chambertin-premier-cru-petits-cazetiers', 'name': 'Petits Cazetiers', 'official': 'Gevrey-Chambertin premier cru Petits Cazetiers', 'climat': 'Petits Cazetiers', 'grade': 'premier', 'kind': 'denom', 'village': 'Gevrey-Chambertin', 'parent': 'gevrey-chambertin-premier-cru'},
    {'id': 'chambertin', 'name': 'Chambertin', 'official': 'Chambertin', 'grade': 'grand', 'kind': 'app', 'village': 'Gevrey-Chambertin'},
    {'id': 'charmes-chambertin', 'name': 'Charmes-Chambertin', 'official': 'Charmes-Chambertin', 'grade': 'grand', 'kind': 'app', 'village': 'Gevrey-Chambertin'},
    {'id': 'chambolle-musigny', 'name': 'Chambolle-Musigny', 'official': 'Chambolle-Musigny', 'grade': 'village', 'kind': 'app', 'village': 'Chambolle-Musigny'},
    {'id': 'chambolle-musigny-premier-cru-les-amoureuses', 'name': 'Les Amoureuses', 'official': 'Chambolle-Musigny premier cru Les Amoureuses', 'climat': 'Les Amoureuses', 'grade': 'premier', 'kind': 'denom', 'village': 'Chambolle-Musigny', 'parent': 'chambolle-musigny-premier-cru'},
    {'id': 'chambolle-musigny-premier-cru', 'name': 'Chambolle-Musigny 1er Cru', 'official': 'Chambolle-Musigny premier cru', 'grade': 'premier', 'kind': 'aggregate', 'village': 'Chambolle-Musigny'},
    {'id': 'morey-saint-denis-premier-cru-les-charmes', 'name': 'Les Charmes', 'official': 'Morey-Saint-Denis premier cru Les Charmes', 'climat': 'Les Charmes', 'grade': 'premier', 'kind': 'denom', 'village': 'Morey-Saint-Denis', 'parent': 'morey-saint-denis-premier-cru'},
    {'id': 'gevrey-chambertin-premier-cru-les-charmes', 'name': 'Les Charmes', 'official': 'Gevrey-Chambertin premier cru Les Charmes', 'climat': 'Les Charmes', 'grade': 'premier', 'kind': 'denom', 'village': 'Gevrey-Chambertin', 'parent': 'gevrey-chambertin-premier-cru'},
    {'id': 'meursault', 'name': 'Meursault', 'official': 'Meursault', 'grade': 'village', 'kind': 'app', 'village': 'Meursault'},
    {'id': 'meursault-premier-cru', 'name': 'Meursault 1er Cru', 'official': 'Meursault premier cru', 'grade': 'premier', 'kind': 'aggregate', 'village': 'Meursault', 'parent': 'meursault'},
    {'id': 'meursault-premier-cru-perrieres', 'name': 'Perrières', 'official': 'Meursault premier cru Perrières', 'climat': 'Perrières', 'grade': 'premier', 'kind': 'denom', 'village': 'Meursault', 'parent': 'meursault-premier-cru'},
    {'id': 'corton', 'name': 'Corton', 'official': 'Corton', 'grade': 'grand', 'kind': 'app', 'village': 'Aloxe-Corton'},
    {'id': 'corton-le-corton', 'name': 'Le Corton', 'official': 'Corton Le Corton', 'climat': 'Le Corton', 'grade': 'grand', 'kind': 'denom', 'village': 'Aloxe-Corton', 'parent': 'corton'},
    {'id': 'corton-les-bressandes', 'name': 'Les Bressandes', 'official': 'Corton Les Bressandes', 'climat': 'Les Bressandes', 'grade': 'grand', 'kind': 'denom', 'village': 'Aloxe-Corton', 'parent': 'corton'},
    {'id': 'corton-les-renardes', 'name': 'Les Renardes', 'official': 'Corton Les Renardes', 'climat': 'Les Renardes', 'grade': 'grand', 'kind': 'denom', 'village': 'Aloxe-Corton', 'parent': 'corton'},
    {'id': 'bourgogne', 'name': 'Bourgogne', 'official': 'Bourgogne', 'grade': 'regional', 'kind': 'app', 'village': ''},
    {'id': 'echezeaux', 'name': 'Echezeaux', 'official': 'Echezeaux', 'grade': 'grand', 'kind': 'app', 'village': 'Vosne-Romanée'},
    {'id': 'bienvenues-batard-montrachet', 'name': 'Bienvenues-Bâtard-Montrachet', 'official': 'Bienvenues-Bâtard-Montrachet', 'grade': 'grand', 'kind': 'app', 'village': 'Puligny-Montrachet'},
    {'id': 'puligny-montrachet', 'name': 'Puligny-Montrachet', 'official': 'Puligny-Montrachet', 'grade': 'village', 'kind': 'app', 'village': 'Puligny-Montrachet'},
    {'id': 'chablis', 'name': 'Chablis', 'official': 'Chablis', 'grade': 'village', 'kind': 'app', 'village': 'Chablis'},
    {'id': 'chablis-grand-cru', 'name': 'Chablis Grand Cru', 'official': 'Chablis Grand Cru', 'grade': 'grand', 'kind': 'app', 'village': 'Chablis'},
    {'id': 'chablis-grand-cru-les-clos', 'name': 'Les Clos', 'official': 'Chablis Grand Cru Les Clos', 'climat': 'Les Clos', 'grade': 'grand', 'kind': 'denom', 'village': 'Chablis', 'parent': 'chablis-grand-cru'},
    {'id': 'chambolle-musigny-premier-cru-les-feusselottes', 'name': 'Les Feusselottes ou Les Feusselotes', 'official': 'Chambolle-Musigny premier cru Les Feusselottes ou Les Feusselotes', 'climat': 'Les Feusselottes ou Les Feusselotes', 'grade': 'premier', 'kind': 'denom', 'village': 'Chambolle-Musigny', 'parent': 'chambolle-musigny-premier-cru'},
    {'id': 'volnay', 'name': 'Volnay', 'official': 'Volnay', 'grade': 'village', 'kind': 'app', 'village': 'Volnay'},
]

LIEUX = [
    {'id': 'ld-meursault-perrieres', 'name': 'Les Perrières', 'main': 'meursault'},
    {'id': 'ld-meursault-en-luraule', 'name': "En l'Aureole", 'main': 'meursault'},
    {'id': 'ld-gevrey-champs', 'name': 'En Champs', 'main': 'gevrey-chambertin'},
    {'id': 'ld-puligny-montrachet-a', 'name': 'Montrachet', 'main': 'puligny-montrachet'},
    {'id': 'ld-puligny-montrachet-b', 'name': 'Montrachet', 'main': 'puligny-montrachet'},
    {'id': 'ld-gevrey-village', 'name': 'Village', 'main': 'gevrey-chambertin'},
    {'id': 'ld-chambolle-feusselottes', 'name': 'Les Feusselottes', 'main': 'chambolle-musigny'},
    {'id': 'ld-volnay-cave', 'name': 'La Cave', 'main': 'volnay'},
]


class LinkTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = Index(ENTRIES, LIEUX)

    def hit(self, name, appellation='', vineyards=None):
        return match_wine(name, appellation, vineyards or [], self.index)

    def test_premier_cru_climat_with_village(self):
        hit = self.hit('Gevrey-Chambertin 1er Cru Les Cazetiers', 'climat:gevrey-chambertin')
        self.assertEqual(hit['status'], 'linked')
        self.assertEqual(hit['places'], ['climat:gevrey-chambertin-premier-cru-les-cazetiers'])

    def test_longer_climat_wins_over_its_suffix(self):
        hit = self.hit('Gevrey-Chambertin 1er Cru Petits Cazetiers', 'climat:gevrey-chambertin-premier-cru')
        self.assertEqual(hit['places'], ['climat:gevrey-chambertin-premier-cru-petits-cazetiers'])
        hit = self.hit('Charmes-Chambertin Grand Cru', 'climat:charmes-chambertin')
        self.assertEqual(hit['status'], 'already')

    def test_grand_cru_name_does_not_swallow_the_village(self):
        hit = self.hit('Gevrey-Chambertin', 'climat:gevrey-chambertin')
        self.assertEqual(hit['status'], 'unmatched')
        self.assertEqual(hit['places'], [])

    def test_chambertin_grand_cru(self):
        hit = self.hit('Chambertin Grand Cru', 'climat:chambertin')
        self.assertEqual(hit['status'], 'already')
        hit = self.hit('Chambertin Grand Cru', 'climat:gevrey-chambertin')
        self.assertEqual(hit['places'], ['climat:chambertin'])

    def test_accents_hyphens_and_articles(self):
        hit = self.hit('Échézeaux', 'climat:echezeaux')
        self.assertEqual(hit['status'], 'already')
        hit = self.hit('Corton-Bressandes', 'climat:corton')
        self.assertEqual(hit['places'], ['climat:corton-les-bressandes'])

    def test_article_distinguishes_le_corton_from_corton(self):
        self.assertEqual(self.hit('Corton Grand Cru', 'climat:corton')['status'], 'already')
        self.assertEqual(self.hit('Corton Le Corton', 'climat:corton')['places'], ['climat:corton-le-corton'])

    def test_shared_climat_name_is_not_guessed(self):
        hit = self.hit('Les Charmes')
        self.assertEqual(hit['status'], 'ambiguous')
        hit = self.hit('Gevrey-Chambertin 1er Cru Les Charmes')
        self.assertEqual(hit['places'], ['climat:gevrey-chambertin-premier-cru-les-charmes'])

    def test_village_lieu_dit_without_premier_cru_is_not_promoted(self):
        hit = self.hit('Meursault Les Perrières', 'climat:meursault')
        self.assertEqual(hit['status'], 'linked')
        self.assertEqual(hit['places'], ['lieudit:ld-meursault-perrieres'])
        hit = self.hit('Meursault 1er Cru Perrières', 'climat:meursault')
        self.assertEqual(hit['places'], ['climat:meursault-premier-cru-perrieres'])

    def test_cuvee_title_is_not_a_climat(self):
        hit = self.hit("Gevrey-Chambertin Cuvée de l'Abeille", 'climat:gevrey-chambertin')
        self.assertEqual(hit['status'], 'unmatched')

    def test_duplicate_lieu_dit_name_is_ambiguous(self):
        hit = self.hit('Puligny-Montrachet Montrachet', 'climat:puligny-montrachet')
        self.assertEqual(hit['status'], 'ambiguous')

    def test_regional_appellation_does_not_license_another_village(self):
        hit = self.hit('Bourgogne Pinot Noir', 'climat:bourgogne')
        self.assertEqual(hit['status'], 'unmatched')

    def test_reviewed_spelling(self):
        hit = self.hit('Bienvenue-Bâtard-Montrachet')
        self.assertEqual(hit['places'], ['climat:bienvenues-batard-montrachet'])

    def test_two_named_corton_climats(self):
        hit = self.hit('Corton Les Bressandes et Les Renardes', 'climat:corton')
        self.assertEqual(hit['status'], 'linked')
        self.assertEqual(hit['places'], ['climat:corton-les-bressandes', 'climat:corton-les-renardes'])

    def test_grade_word_is_part_of_chablis_grand_cru(self):
        self.assertEqual(self.hit('Chablis', 'climat:chablis')['status'], 'unmatched')
        self.assertEqual(self.hit('Chablis Réserve de Vaudon', 'climat:chablis')['status'], 'unmatched')
        self.assertEqual(self.hit('Chablis Grand Cru Les Clos', 'climat:chablis')['places'], ['climat:chablis-grand-cru-les-clos'])

    def test_hyphenated_grand_cru_is_not_the_shorter_name(self):
        self.assertEqual(self.hit('Mazy-Chambertin Grand Cru', 'climat:charmes-chambertin')['places'], [])
        self.assertNotIn('climat:chambertin', self.hit('Mazy-Chambertin Grand Cru', 'climat:charmes-chambertin')['candidates'])

    def test_village_level_word_is_not_a_lieu_dit(self):
        self.assertEqual(self.hit('Gevrey-Chambertin Village', 'climat:gevrey-chambertin')['status'], 'unmatched')

    def test_ou_alias_matches_the_premier_cru(self):
        hit = self.hit('Chambolle-Musigny 1er Cru Les Feusselottes', 'climat:chambolle-musigny-premier-cru')
        self.assertEqual(hit['places'], ['climat:chambolle-musigny-premier-cru-les-feusselottes'])

    def test_shorter_lieu_dit_does_not_take_a_longer_name(self):
        self.assertEqual(self.hit('Volnay Clos de la Cave', 'climat:volnay')['status'], 'unmatched')

    def test_does_not_repeat_an_existing_vineyard(self):
        hit = self.hit('Corton Les Bressandes', 'climat:corton', ['climat:corton-les-bressandes'])
        self.assertEqual(hit['status'], 'already')


class ReportTest(unittest.TestCase):
    def test_report_counts_and_ambiguous_wines_were_not_guessed(self):
        report_path = ROOT / 'docs/burgundy-wine-climat-link-report-2026-12-13.json'
        producers_path = ROOT / 'content/producers.json'
        if not report_path.exists():
            self.skipTest('report not written')
        report = json.loads(report_path.read_text())
        counts = report['counts']
        self.assertEqual(sum(counts.values()), report['burgundy_wines'])
        self.assertEqual(counts['linked'], 206)
        self.assertEqual(counts['ambiguous'], 5)
        self.assertIn('Licence Ouverte', report['source']['licence'])
        wines = {}
        for producer in json.loads(producers_path.read_text()):
            for wine in producer.get('wines') or []:
                wines[wine['id']] = wine
        linked = {row['wine_id']: row['places'] for row in report['linked']}
        self.assertEqual(len(linked), counts['linked'])
        for wine_id, places in linked.items():
            wine = wines[wine_id]
            have = [wine.get('appellation')] + list(wine.get('vineyards') or [])
            for place in places:
                self.assertIn(place, have, wine_id)
        for sample in report['samples']['ambiguous']:
            wine = wines[sample['wine_id']]
            # An existing appellation may already be one of the candidates. The matcher must not guess the other one into vineyards.
            self.assertFalse(set(sample['candidates']) & set(wine.get('vineyards') or []), sample['wine_id'])
        clair = wines['domaine-bruno-clair-gevrey-chambertin-premier-cazetiers-rouge']
        self.assertIn('climat:gevrey-chambertin-premier-cru-les-cazetiers', clair['vineyards'])


if __name__ == '__main__':
    unittest.main()

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from import_us_wines import extract, merge, wine_fact

class USWineImportTest(unittest.TestCase):
    def test_literal_names_and_colour(self):
        self.assertEqual(wine_fact('2023 Estate Pinot Noir'),{'name':'Estate Pinot Noir','colour':'rouge','grapes':['Pinot Noir']})
        self.assertEqual(wine_fact('2025 Cabernet Sauvignon Pink')['colour'],'rose')
        self.assertEqual(wine_fact('2024 White Pinot Noir')['colour'],'blanc')
        self.assertEqual(wine_fact('2024 Pinot Noir Blanc')['colour'],'blanc')
        self.assertEqual(wine_fact('2025 Grenache Blanc')['grapes'],['Grenache Blanc'])
        self.assertEqual(wine_fact('2023 Pinot Noir Rosé')['colour'],'rose')

    def test_no_events_collections_prose_or_packaging(self):
        for title in ['Our Pinot Noir journey since 2007','2022 Cabernet Sauvignon Magnum','2022 Cabernet Sauvignon 1.5L',
                      '2023 Chardonnay 45.00 USD','2023 Merlot named one of the best by Food and Wine magazine',
                      '2024 Pinot Noir Learn more','Waitlist for Pinot Noir & Mushrooms on October 30, 2026',
                      '2023 Pinot Noir NOT YET RELEASED','2023 Sparkling Pinot Noir']:
            self.assertIsNone(wine_fact(title),title)
        self.assertIsNone(wine_fact('Cabernet Sauvignon'))
        self.assertIsNotNone(wine_fact('Cabernet Sauvignon',True))

    def test_extract_deduplicates_and_ignores_navigation(self):
        html='''<nav><a href="/wine">2023 Cabernet Sauvignon</a></nav>
        <h2>2022 Estate Pinot Noir</h2><h3>2023 Estate Pinot Noir</h3>
        <script type="application/ld+json">{"@type":"Product","name":"Estate Chardonnay"}</script>'''
        self.assertEqual({x['name'] for x in extract(html)},{'Estate Pinot Noir','Estate Chardonnay'})

    def test_apply_is_idempotent_preserves_existing_wines_and_rejects_foreign_redirect(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);data=b'<h2>2023 Example Wines Estate Pinot Noir</h2><h2>2024 Estate Chardonnay</h2>'
            (root/'example.html').write_bytes(data)
            meta={'id':'example','url':'https://example.com/wines','sha256':hashlib.sha256(data).hexdigest()}
            (root/'example.json').write_text(json.dumps(meta))
            original={'id':'original','name':'Estate Pinot Noir','colour':'rouge'}
            p={'id':'example','name':'Example Wines','region':'napa','site':'https://example.com/','sources':[],'wines':[original]}
            report=merge([p],root,'2026-10-19')
            self.assertEqual(len(report['added']),1)
            self.assertEqual(p['wines'][0],original)
            self.assertEqual(p['wines'][1]['source_url'],meta['url'])
            self.assertEqual(merge([p],root,'2026-10-19')['added'],[])
            meta['url']='https://unrelated.com/wines';(root/'example.json').write_text(json.dumps(meta))
            self.assertEqual(merge([p],root,'2026-10-19')['pages'],[])

if __name__=='__main__':unittest.main()

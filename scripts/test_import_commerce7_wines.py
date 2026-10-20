import unittest
import hashlib, json, tempfile
from pathlib import Path
from import_commerce7_wines import product_fact, belongs_to_brand, label_key, source_vintage, catalog_products

class PublicStorefrontWineTest(unittest.TestCase):
    def wine(self, **kw):
        return {'id':'public-product','type':'Wine','webStatus':'Available','title':'2023 Example Reserve','wine':{'type':'Red','countryCode':'US','varietals':[{'varietal':'Cabernet Sauvignon','percentage':90}]},**kw}
    def test_publisher_wine_type_not_guessed_from_marketing_name(self):
        self.assertEqual(product_fact(self.wine()),{'name':'Example Reserve','colour':'rouge','grapes':['Cabernet Sauvignon']})
        self.assertEqual(product_fact(self.wine(wine={'type':'White'}))['colour'],'blanc')
    def test_no_merchandise_foreign_hidden_packaging_or_ambiguous_colour(self):
        for p in [self.wine(type='Merchandise'),self.wine(webStatus='Not Available'),
                  self.wine(title='2023 Example Reserve Magnum'),self.wine(wine={'countryCode':'FR','type':'Red'}),
                  self.wine(security={'displayOption':'Hide Product'}),self.wine(wine={'type':'Sparkling'})]:
            self.assertIsNone(product_fact(p))
    def test_shared_store_does_not_establish_producer_identity(self):
        p=self.wine(title='2023 Rodney Strong Cabernet Sauvignon',collections=[{'title':'Rodney Strong'}])
        self.assertFalse(belongs_to_brand(p,'Davis Bynum Winery'))
        self.assertTrue(belongs_to_brand(p,'Rodney Strong Vineyards'))
        self.assertEqual(label_key({'name':'Beaux Frères Guadalupe Pinot Noir','colour':'rouge','grapes':['Pinot Noir']},'Beaux Frères'),label_key({'name':'Guadalupe Vineyard Pinot Noir','colour':'rouge','grapes':['Pinot Noir']},'Beaux Frères'))

    def test_no_typed_wine_test_products_sets_or_custom_gifts(self):
        for name in ['2023 Test Product #1','2023 Cabernet Sauvignon in a Custom Wood Box','2023 Cabernet Sauvignon, Cheers!','2023 Single Vineyard Showcase','2023 Portfolio of Cabernet Sauvignon']:
            self.assertIsNone(product_fact(self.wine(title=name)),name)
        self.assertIsNone(product_fact(self.wine(variants=[{'volumeInML':4500,'title':'1'}])))

    def test_latest_published_vintage_precedes_old_library_records(self):
        old=self.wine(title='2010 Estate Cabernet Sauvignon',wine={'type':'Red','vintage':2010})
        new=self.wine(title='2024 Estate Cabernet Sauvignon',wine={'type':'Red','vintage':2024})
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'page.json';data=json.dumps({'products':[old,new]}).encode();path.write_bytes(data)
            rows=catalog_products({'pages':[{'path':str(path),'sha256':hashlib.sha256(data).hexdigest()}]})
            self.assertEqual([source_vintage(p) for p,page in rows],[2024,2010])

    def test_explicit_sparkling_rose_is_supported(self):
        p=self.wine(title='2023 Sparkling Pinot Noir Rosé',wine={'type':'Sparkling'})
        self.assertEqual(product_fact(p)['colour'],'rose');self.assertEqual(product_fact(p)['style'],'sparkling')

if __name__=='__main__':unittest.main()

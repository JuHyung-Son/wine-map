import json
import unittest
from import_bcellars_vineyards import import_features

class PublisherVineyardTest(unittest.TestCase):
    def feature(self, name='Beckstoffer To Kalon Vineyard', kind='Vineyard'):
        return {'type':'Feature','id':'block-1','geometry':{'type':'Polygon','coordinates':[[[-122.4,38.4],[-122.39,38.4],[-122.39,38.41],[-122.4,38.4]]]},
                'properties':{'Name':name,'Property':kind,'AVA':'Napa Valley','SubAVA':'Oakville'}}

    def test_imports_source_boundary_and_canonical_name_without_winery_geocode(self):
        entry={'id':'named-to-kalon','name':'Beckstoffer To Kalon','region':'napa'}
        catalog=[entry]
        source={'features':[self.feature(),self.feature('B Cellars Winery','Winery')]}
        result=import_features(source,catalog,{},'2026-10-19')
        self.assertEqual(len(result['features']),1)
        self.assertEqual(len(catalog),1)
        self.assertEqual(entry['geometry_ids'],['bcellars-block-1'])
        self.assertEqual(json.loads(json.dumps(result['features'][0]['geometry'])),source['features'][0]['geometry'])
        self.assertTrue(result['features'][0]['properties']['approx'])
        again=import_features(source,catalog,result,'2026-10-19')
        self.assertEqual(again,result)
        self.assertEqual(entry['geometry_ids'],['bcellars-block-1'])

    def test_detects_empty_or_changed_source_instead_of_retaining_old_results(self):
        with self.assertRaises(ValueError):
            import_features({'features':[]},[],{'features':[{'properties':{'source_url':'https://twomey.com/'}}]},'2026-10-19')
        f=self.feature();f['properties']['AVA']='unknown'
        with self.assertRaises(KeyError):import_features({'features':[f]},[],{},'2026-10-19')

if __name__=='__main__':unittest.main()

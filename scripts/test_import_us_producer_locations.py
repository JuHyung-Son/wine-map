import unittest
from import_us_producer_locations import choose, apply

def c(source='official',point=None):
    return {'source':source,'point':point or [-122.4,38.4],'url':'https://example.com/location','name':'Example Winery'}

class ProducerLocationTest(unittest.TestCase):
    def test_prefer_cc0_when_sources_agree(self):
        self.assertEqual(choose({'candidates':[c(),c('wikidata'),c('osm')]} )['source'],'wikidata')
    def test_reject_conflicts_not_guess_winery_or_tasting_room(self):
        self.assertIsNone(choose({'candidates':[c(),c('wikidata',[-123,38.5])]}))
        self.assertIsNone(choose({'candidates':[c()], 'association_points':[[-123,38.5]]}))
        self.assertIsNone(choose({'candidates':[c(point=[-105,40])]}))
    def test_corroborate_instead_of_copying_association_point(self):
        p=[-122.4002,38.4001]
        result=choose({'candidates':[c(),c('wikidata',[-123,38.5])], 'association_points':[p]})
        self.assertEqual(result['point'],[-122.4,38.4])
    def test_distinct_venues_need_independent_support(self):
        self.assertIsNone(choose({'candidates':[c('osm'),c('osm',[-123,38.5])]}))
        self.assertEqual(choose({'candidates':[c(),c('osm'),c('osm',[-123,38.5])]} )['source'],'official')
    def test_existing_coordinates_are_preserved(self):
        p={'id':'x','region':'napa','lonlat':[-122.5,38.5]}
        report=apply([p],[{'id':'x','candidates':[c()]}],'2026-10-19')
        self.assertEqual(p['lonlat'],[-122.5,38.5]);self.assertEqual(report['counts'],{'preserved':1})

if __name__=='__main__':unittest.main()

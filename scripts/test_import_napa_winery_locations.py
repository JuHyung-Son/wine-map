import unittest
from import_napa_winery_locations import merge, identity

class NapaWineryLocationTest(unittest.TestCase):
    def feature(self,name='Example Winery',status='PROD',oid=1):
        return {'geometry':{'type':'Point','coordinates':[-122.4123,38.4234]},'properties':{'Name':name,'Status':status,'StreetAddr':'1 WINERY RD','OBJECTID':oid}}
    def producer(self):return {'id':'example','name':'Example Vineyards','region':'napa','lonlat':None}
    def test_only_existing_production_points_with_source(self):
        p=self.producer();r=merge([p],{'features':[self.feature()]},'2026-10-19')
        self.assertEqual(r['counts'],{'located':1});self.assertEqual(p['coord_src'],'napa-county');self.assertIn('objectIds=1',p['coord_evidence']);self.assertEqual(p['address'],'1 WINERY RD')
        self.assertNotEqual(identity("Stag's Leap Wine Cellars"),identity("Stags' Leap Winery"))
    def test_no_pending_or_ambiguous_sites_and_no_coordinate_overwrite(self):
        p=self.producer();merge([p],{'features':[self.feature(status='APVD')]},'2026-10-19');self.assertIsNone(p['lonlat'])
        merge([p],{'features':[self.feature(),self.feature(oid=2)]},'2026-10-19');self.assertIsNone(p['lonlat'])
        p['lonlat']=[-122.5,38.5];merge([p],{'features':[self.feature()]},'2026-10-19');self.assertEqual(p['lonlat'],[-122.5,38.5])

if __name__=='__main__':unittest.main()

import unittest
from import_us_producer_directories import clean_url, merge, parse_napa, parse_sonoma, parse_oregon

class DirectoryImportTest(unittest.TestCase):
    def row(self,name,region='napa'):
        return dict(name=name,region=region,site='https://example.org',source='https://example.org/directory')

    def test_preserves_existing_and_deduplicates(self):
        original=[dict(id='far-niente',name='Far Niente',wines=[{'name':'Existing'}])]
        out,audit=merge(original,[self.row('Far Niente Winery'),self.row('New Winery'),self.row('New Winery')],'2026-10-19')
        self.assertEqual(out[0],original[0]);self.assertEqual(len(out),2)
        self.assertEqual([r['status'] for r in audit],['matched','added','matched'])
        self.assertIsNone(out[1]['lonlat']);self.assertEqual(out[1]['wines'],[])

    def test_distinct_brands_remain_distinct(self):
        out,_=merge([],[self.row('Stag’s Leap Wine Cellars'),self.row('Stags’ Leap Winery')],'2026-10-19')
        self.assertEqual(len(out),2)

    def test_venues_and_combined_identities_deferred(self):
        out,audit=merge([],[self.row('Aperture Cellars / Devil Proof Vineyards'),self.row('Example Tasting Room','willamette'),self.row('President','willamette')],'2026-10-19')
        self.assertEqual(out,[]);self.assertTrue(all(r['status']=='deferred' for r in audit))

    def test_url_cleanup_and_empty_directory_fail(self):
        self.assertEqual(clean_url('https://example.org/?utm_source=x&foo=1#map'),'https://example.org/?foo=1')
        with self.assertRaises(ValueError):clean_url('javascript:bad')
        for parser in (parse_napa,parse_sonoma,parse_oregon):
            with self.assertRaises(ValueError):parser('<html></html>')

if __name__=='__main__':unittest.main()

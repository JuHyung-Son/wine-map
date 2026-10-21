import unittest
from build_priorat import convert

class PrioratPreviewTest(unittest.TestCase):
    def fixture(self, ring='41.2 0.8 41.21 0.8 41.21 0.81 41.2 0.8'):
        rows=''.join(f'<f:winevillage><f:id>{i}</f:id><f:name>Village {i}</f:name><g:Polygon><g:exterior><g:LinearRing><g:posList>{ring}</g:posList></g:LinearRing></g:exterior></g:Polygon></f:winevillage>' for i in range(12))
        return f'<root xmlns:f="http://www.opengis.net/fes/2.0" xmlns:g="http://www.opengis.net/gml">{rows}</root>'
    def test_axis_and_identity(self):
        d=convert(self.fixture(),'2026-10-21')
        self.assertEqual(d['boundaries']['features'][0]['geometry']['coordinates'][0][0][0],[.8,41.2])
        self.assertEqual(d['entries'][0]['id'],'priorat-village-0')
        self.assertEqual(d['usage'],'user-approved')
    def test_invalid_geometry_and_count(self):
        for raw in [self.fixture('0.8 41.2 0.8 41.21 0.81 41.21 0.8 41.2'),self.fixture('41.2 0.8 41.21 0.8'),'<root/>']:
            with self.assertRaises(ValueError):convert(raw,'2026-10-21')


class PrioratExpansionTest(unittest.TestCase):
    def test_parcels_strip_identity_and_private_fields(self):
        from build_priorat_parcels import convert
        row={'properties':{'gid':'1','name':'JC974','partner_id':'private','rural_lo':'Solanes'},'geometry':{'type':'Polygon','coordinates':[[[.8,41.2],[.81,41.2],[.81,41.21],[.8,41.2]]]}}
        data=convert({'features':[row]},'2026-10-21')
        p=data['features'][0]['properties']
        self.assertEqual(p['name'],'')
        self.assertEqual(p['area'],'Solanes')
        self.assertEqual(p['min_display_zoom'],15)
        self.assertNotIn('partner_id',p)
        self.assertNotIn('JC974',str(p))
        with self.assertRaises(ValueError):convert({'features':[row,row]},'2026-10-21')
    def test_public_directory_and_legal_suffix_matching(self):
        from import_priorat_producers import normalize,parse_directory
        self.assertEqual(normalize('Clos Mogador, S.L.'),normalize('Clos Mogador'))
        self.assertEqual(normalize('Castelo de Pedregosa SL'),normalize('Castelo de Pedregosa'))
        self.assertTrue(normalize('Castelo de Pedregosa').endswith('pedregosa'))
        self.assertNotEqual(normalize('Mas Martinet Assessoraments, S.L.'),normalize('Mas Martinet Viticultors'))
        rows=parse_directory('<div class="doq-tit"><a href="https://example.org/a/">Buil &amp; Giné</a></div><div class="doq-vila">Gratallops</div>')
        self.assertEqual(rows,[('https://example.org/a/','Buil & Giné','Gratallops')])

class PrioratLocalityTest(unittest.TestCase):
    def test_exact_association_without_renaming_vineyard(self):
        from build_priorat_parcels import convert
        row={'properties':{'gid':'1','rural_lo':'Socarrats (Gratallops)'},'geometry':{'type':'Polygon','coordinates':[[[.8,41.2],[.81,41.2],[.81,41.21],[.8,41.2]]]}}
        locality={'properties':{'gid':'2','name':'Socarrats (Gratallops)'}}
        p=convert({'features':[row]},'2026-10-21',{'features':[locality]})['features'][0]['properties']
        self.assertEqual(p['locality_id'],'priorat-paratge-2')
        self.assertEqual(p['name'],'')
        with self.assertRaises(ValueError):convert({'features':[row]},'2026-10-21',{'features':[]})
        with self.assertRaises(ValueError):convert({'features':[row]},'2026-10-21',{'features':[locality,locality]})

class PrioratDirectoryMarkerTest(unittest.TestCase):
    def test_explicit_marker_not_viewport(self):
        from import_priorat_producers import parse_directory_marker
        raw = "var lat = 41.2; var lon = 0.8; mapcenter_doq_celler_11 = new google.maps.LatLng(lat, lon);"
        self.assertIsNone(parse_directory_marker(raw))
        raw += "new google.maps.Marker({ position: mapcenter_doq_celler_11,"
        self.assertEqual(parse_directory_marker(raw), [.8, 41.2])
        with self.assertRaises(ValueError):
            parse_directory_marker(raw.replace('41.2', '0.0'))

if __name__=='__main__':unittest.main()

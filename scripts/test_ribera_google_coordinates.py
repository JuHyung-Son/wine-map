import unittest
from import_ribera_google_coordinates import place_coordinates
class Coordinates(unittest.TestCase):
 def test_place_not_camera(self):
  self.assertEqual(place_coordinates('https://www.google.com/maps/place/Winery/@42,-4,17z/data=!8m2!3d41.7!4d-3.8'),[-3.8,41.7])
 def test_reject_search_and_camera(self):
  for url in ['https://www.google.com/maps/search/winery/@41,-3,17z','https://www.google.com/maps/place/winery/@41,-3,17z','https://evil.example/maps/place/winery/data=!3d41!4d-3']:
   with self.assertRaises(ValueError):place_coordinates(url)
if __name__=='__main__':unittest.main()

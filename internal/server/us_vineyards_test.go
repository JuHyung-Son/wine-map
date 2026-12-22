package server

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/geojson"

	"winemap/internal/tiles"
)

func TestUSVineyards(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"provenance": map[string]string{"license": "ODbL-1.0"}}
	for _, id := range []string{"osm-way-1", "osm-way-2"} {
		f := geojson.NewFeature(orb.Polygon{{{-123, 45}, {-122.99, 45}, {-122.99, 45.01}, {-123, 45}}})
		f.Properties = geojson.Properties{"id": id, "name": "Same Vineyard", "region": "willamette", "source": "osm", "source_url": "https://www.openstreetmap.org/way/1", "center": []float64{-122.995, 45.002}}
		fc.Append(f)
	}
	raw, _ := json.Marshal(fc)
	path := filepath.Join(dir, "us-vineyards", "willamette.geojson")
	if err := os.WriteFile(path, raw, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	if len(s.vineyards.entries) != 2 {
		t.Fatal("lost polygons")
	}
	r := httptest.NewRequest("GET", "/api/us-vineyards/willamette", nil)
	r.SetPathValue("region", "willamette")
	w := httptest.NewRecorder()
	s.handleUSVineyards(w, r)
	// serveGz handles non-gzip clients.
	var got geojson.FeatureCollection
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Features) != 3 {
		t.Fatalf("expected two polygons and one name, got %d", len(got.Features))
	}
	if got.ExtraMembers["provenance"] == nil {
		t.Fatal("lost downloadable license provenance")
	}
	fc.Features[0].Properties["source_url"] = "https://example.com/unverified"
	raw, _ = json.Marshal(fc)
	os.WriteFile(path, raw, 0644)
	if err := s.loadUSVineyards(dir); err == nil {
		t.Fatal("unverified source accepted")
	}
}

func TestNamedVineyardSearchAndUnlocatedSites(t *testing.T) {
	dir := t.TempDir()
	catalog := []NamedVineyard{{ID: "named-cix", Name: "CIX", Region: "sonoma", Producer: "Aubert", Source: "official", SourceURL: "https://www.aubertwines.com/vineyards/", Accessed: "2026-10-19", Aliases: []string{"오베르"}}}
	write := func() {
		t.Helper()
		raw, _ := json.Marshal(catalog)
		if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
			t.Fatal(err)
		}
	}
	write()
	s := &Server{}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, q := range [][2]string{{"aubert", ""}, {"cix", ""}, {"", koFold("오베르")}} {
		hits := s.searchVineyards(q[0], q[1])
		if len(hits) != 1 || hits[0].BBox != nil || hits[0].Type != "vineyard" {
			t.Fatalf("unexpected named search: %+v", hits)
		}
	}
	if len(s.searchVineyards("unknown", "")) != 0 {
		t.Fatal("irrelevant search hit")
	}
	catalog[0].BBox = &[4]float64{-123, 38, -122, 39}
	write()
	if err := s.loadNamedVineyards(dir); err == nil {
		t.Fatal("invented location accepted")
	}
}

func TestNamedVineyardGeometryReferences(t *testing.T) {
	dir := t.TempDir()
	b := [4]float64{-123, 45, -122.99, 45.01}
	s := &Server{vineyards: &vineyardData{entries: map[string][]byte{}, named: map[string]NamedVineyard{
		"osm-way-1": {ID: "osm-way-1", Name: "Shea Vineyard", Region: "willamette", Source: "osm", SourceURL: "https://www.openstreetmap.org/way/1", BBox: &b},
	}}}
	catalog := []NamedVineyard{{ID: "named-shea", Name: "Shea Vineyard", Region: "willamette", Producer: "Penner-Ash", Source: "official", SourceURL: "https://www.pennerash.com/vineyards.html", Accessed: "2026-10-19", GeometryIDs: []string{"osm-way-1"}}}
	raw, _ := json.Marshal(catalog)
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	hits := s.searchVineyards("shea", "")
	if len(hits) != 1 || hits[0].ID != "named-shea" || hits[0].BBox == nil || *hits[0].BBox != b || len(hits[0].Vineyards) != 1 {
		t.Fatalf("duplicate or unlocated mapped name: %+v", hits)
	}
	if len(s.vineyards.named["named-shea"].GeometrySources) != 1 {
		t.Fatal("lost OSM attribution")
	}
	catalog[0].GeometryIDs = []string{"missing"}
	raw, _ = json.Marshal(catalog)
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
	if err := s.loadNamedVineyards(dir); err == nil {
		t.Fatal("unknown geometry accepted")
	}
}

func TestUSVineyardViewport(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	for i, region := range []string{"napa", "sonoma"} {
		x := -122.5 + float64(i)*.02
		fc := geojson.NewFeatureCollection()
		fc.ExtraMembers = geojson.Properties{"provenance": map[string]string{"license": "ODbL-1.0"}}
		f := geojson.NewFeature(orb.Polygon{{{x, 38.4}, {x + .01, 38.4}, {x + .01, 38.41}, {x, 38.4}}})
		f.Properties = geojson.Properties{"id": region + "-test", "region": region, "source": "osm", "source_url": "https://www.openstreetmap.org/way/1"}
		fc.Append(f)
		raw, _ := json.Marshal(fc)
		if err := os.WriteFile(filepath.Join(dir, "us-vineyards", region+".geojson"), raw, 0644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		bbox        string
		code, count int
	}{
		{"-122.51,38.39,-122.46,38.42", 200, 2},
		{"-122.501,38.399,-122.489,38.411", 200, 1},
		{"3,48,4,49", 200, 0},
		{"", 400, 0}, {"NaN,38,-122,39", 400, 0}, {"-122,38,-123,39", 400, 0}, {"-200,38,-122,39", 400, 0},
	} {
		t.Run(tc.bbox, func(t *testing.T) {
			request := httptest.NewRequest("GET", "/api/us-vineyards?bbox="+tc.bbox, nil)
			response := httptest.NewRecorder()
			s.handleUSVineyardViewport(response, request)
			if response.Code != tc.code {
				t.Fatalf("status %d", response.Code)
			}
			if tc.code != 200 {
				return
			}
			var fc geojson.FeatureCollection
			if err := json.Unmarshal(response.Body.Bytes(), &fc); err != nil {
				t.Fatal(err)
			}
			if len(fc.Features) != tc.count {
				t.Fatalf("got %d features, want %d", len(fc.Features), tc.count)
			}
			if fc.ExtraMembers["sources"] == nil {
				t.Fatal("missing source provenance")
			}
		})
	}
}

func TestProducerVineyardGeography(t *testing.T) {
	dir := t.TempDir()
	polygon := geojson.NewFeature(orb.Polygon{{{-122.4, 38.4}, {-122.39, 38.4}, {-122.39, 38.41}, {-122.4, 38.4}}})
	polygon.Properties = geojson.Properties{"id": "publisher-block-1", "name": "Source block", "region": "napa", "source": "official", "source_url": "https://maps.bcellars.com/", "center": []float64{-122.395, 38.402}}
	point := geojson.NewFeature(orb.Point{-123.2499793, 38.5696316})
	point.Properties = geojson.Properties{"id": "publisher-point", "name": "Hirsch Vineyard", "region": "sonoma", "source": "official", "source_url": "https://twomey.com/vineyards/north-coast/hirsch-vineyard/"}
	fc := geojson.NewFeatureCollection()
	fc.Append(polygon)
	fc.Append(point)
	raw, _ := json.Marshal(fc)
	if err := os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	catalog := []NamedVineyard{
		{ID: "named-boundary", Name: "Canonical Vineyard", Region: "napa", Source: "official", SourceURL: "https://www.bcellars.com/vineyard-maps/", Accessed: "2026-10-19", GeometryIDs: []string{"publisher-block-1"}},
		{ID: "named-hirsch", Name: "Hirsch Vineyard", Region: "sonoma", Source: "official", SourceURL: "https://hirschvineyards.com/vineyards/", Accessed: "2026-10-19", GeometryIDs: []string{"publisher-point"}},
	}
	raw, _ = json.Marshal(catalog)
	if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		query, id, kind string
		count           int
	}{{"canonical", "named-boundary", "boundary", 2}, {"hirsch", "named-hirsch", "point", 1}} {
		t.Run(tc.query, func(t *testing.T) {
			hits := s.searchVineyards(tc.query, "")
			if len(hits) != 1 || hits[0].ID != tc.id || hits[0].BBox == nil {
				t.Fatalf("unlocated or duplicate search: %+v", hits)
			}
			e := s.vineyards.named[tc.id]
			if e.LocationKind != tc.kind {
				t.Fatalf("location kind %s", e.LocationKind)
			}
			req := httptest.NewRequest("GET", "/api/us-vineyards/"+e.Region, nil)
			req.SetPathValue("region", e.Region)
			res := httptest.NewRecorder()
			s.handleUSVineyards(res, req)
			var data geojson.FeatureCollection
			if err := json.Unmarshal(res.Body.Bytes(), &data); err != nil {
				t.Fatal(err)
			}
			if len(data.Features) != tc.count {
				t.Fatalf("feature count %d", len(data.Features))
			}
			for _, f := range data.Features {
				if f.Properties["catalog_id"] != tc.id {
					t.Fatal("map click does not open canonical vineyard")
				}
			}
		})
	}
	// The map's point is the publisher's original GPS record, not a fabricated polygon.
	if len(s.vineyards.features) != 3 {
		t.Fatalf("unexpected geography: %d", len(s.vineyards.features))
	}
	polygon.Properties["source_url"] = "http://example.com/unverified"
	raw, _ = json.Marshal(fc)
	os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644)
	if err := (&Server{}).loadNamedVineyards(dir); err == nil {
		t.Fatal("insecure geography source accepted")
	}
}

func TestRegisteredVineyardPointUncertainty(t *testing.T) {
	for _, tc := range []struct {
		method string
		radius float64
		valid  bool
	}{{"map-registration", 0, false}, {"map-registration", 100, true}, {"map-registration", 2001, false}, {"area-estimate", 9750, true}, {"area-estimate", 10001, false}, {"map-registration", 9750, false}} {
		uncertainty := tc.radius
		t.Run(tc.method+fmt.Sprint(uncertainty), func(t *testing.T) {
			dir := t.TempDir()
			fc := geojson.NewFeatureCollection()
			f := geojson.NewFeature(orb.Point{-123.126357, 45.0335})
			f.Properties = geojson.Properties{"id": "registered-jessie", "name": "Jessie Vineyard", "region": "willamette", "source": "official", "source_url": "https://cristomvineyards.com/vineyards/", "approx": true, "location_method": tc.method, "uncertainty_m": uncertainty}
			fc.Append(f)
			raw, _ := json.Marshal(fc)
			os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644)
			catalog := []NamedVineyard{{ID: "named-jessie-vineyard", Name: "Jessie Vineyard", Region: "willamette", Source: "official", SourceURL: "https://cristomvineyards.com/vineyards/", Accessed: "2026-10-20", GeometryIDs: []string{"registered-jessie"}}}
			raw, _ = json.Marshal(catalog)
			os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
			s := &Server{}
			err := s.loadNamedVineyards(dir)
			if !tc.valid {
				if err == nil {
					t.Fatal("invalid registration uncertainty accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			e := s.vineyards.named["named-jessie-vineyard"]
			if e.LocationKind != "point" || e.LocationMethod != tc.method || e.UncertaintyM != uncertainty {
				t.Fatalf("registration metadata lost: %+v", e)
			}
			if len(s.vineyards.features) != 1 {
				t.Fatal("estimated point was turned into a boundary")
			}
			if e.BBox == nil || e.BBox[0] >= -123.127357 || e.BBox[2] <= -123.125357 || e.BBox[1] >= 45.0327 || e.BBox[3] <= 45.0343 {
				t.Fatalf("camera excludes the point's indicative 100m range: %+v", e.BBox)
			}
			if p, ok := s.vineyards.features[0].Geometry.(orb.Point); !ok || p != (orb.Point{-123.126357, 45.0335}) {
				t.Fatal("camera range changed source point geometry")
			}
		})
	}
}

func TestVineyardOSMRepresentativeSource(t *testing.T) {
	for _, host := range []string{"www.openstreetmap.org", "www.openstreetmap.org.example.com"} {
		t.Run(host, func(t *testing.T) {
			dir := t.TempDir()
			f := geojson.NewFeature(orb.Point{-122.884447, 38.65975})
			f.Properties = geojson.Properties{"id": "osm-representative-test", "name": "Lytton Springs", "region": "sonoma", "source": "osm", "source_url": "https://" + host + "/way/1373924764"}
			fc := geojson.NewFeatureCollection()
			fc.Append(f)
			raw, _ := json.Marshal(fc)
			if err := os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644); err != nil {
				t.Fatal(err)
			}
			s := &Server{vineyards: &vineyardData{entries: map[string][]byte{}, named: map[string]NamedVineyard{}}}
			err := s.loadVineyardGeography(dir)
			if host != "www.openstreetmap.org" {
				if err == nil {
					t.Fatal("non-OSM source host accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if e := s.vineyards.named["osm-representative-test"]; e.LocationKind != "point" || e.Source != "osm" {
				t.Fatalf("OSM provenance lost: %+v", e)
			}
		})
	}
}

func TestAnonymousCountyFieldCatalogIdentity(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	fc := geojson.NewFeatureCollection()
	for _, id := range []string{"napa-field-reviewed", "napa-field-anonymous"} {
		f := geojson.NewFeature(orb.Polygon{{{-122.5, 38.5}, {-122.49, 38.5}, {-122.49, 38.51}, {-122.5, 38.5}}})
		f.Properties = geojson.Properties{"id": id, "name": "", "region": "napa", "source": "napa-county", "source_url": "https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0", "center": []float64{-122.495, 38.502}}
		fc.Append(f)
	}
	raw, _ := json.Marshal(fc)
	os.WriteFile(filepath.Join(dir, "us-vineyards", "napa.geojson"), raw, 0644)
	catalog := []NamedVineyard{{ID: "named-reviewed", Name: "Reviewed Vineyard", Region: "napa", Source: "official", SourceURL: "https://example.com/vineyard", Accessed: "2026-10-20", GeometryIDs: []string{"napa-field-reviewed"}}}
	raw, _ = json.Marshal(catalog)
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	e := s.vineyards.named["named-reviewed"]
	if e.BBox == nil || e.LocationKind != "boundary" {
		t.Fatalf("county identity not linked: %+v", e)
	}
	hits := s.searchVineyards("reviewed", "")
	if len(hits) != 1 || hits[0].ID != "named-reviewed" {
		t.Fatalf("duplicate or anonymous search: %+v", hits)
	}
	labels := 0
	for _, f := range s.vineyards.features {
		if _, ok := f.Geometry.(orb.Point); ok {
			labels++
			if f.Properties["catalog_id"] != "named-reviewed" {
				t.Fatal("anonymous label displayed")
			}
		}
	}
	if labels != 1 {
		t.Fatalf("expected one canonical county label, got %d", labels)
	}
}

func TestGoogleMapsVineyardPointSource(t *testing.T) {
	for _, link := range []string{"https://www.google.com/maps/place/McCrea+Vineyard/", "https://www.google.com.example.com/maps/place/McCrea/", "https://www.google.com/search?q=McCrea"} {
		t.Run(link, func(t *testing.T) {
			dir := t.TempDir()
			f := geojson.NewFeature(orb.Point{-122.533067, 38.3364793})
			f.Properties = geojson.Properties{"id": "google-mccrea", "name": "McCrea Vineyard", "region": "sonoma", "source": "google-maps", "source_url": link, "location_method": "google-maps", "uncertainty_m": 250, "approx": true}
			fc := geojson.NewFeatureCollection()
			fc.Append(f)
			raw, _ := json.Marshal(fc)
			if err := os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644); err != nil {
				t.Fatal(err)
			}
			s := &Server{vineyards: &vineyardData{entries: map[string][]byte{}, named: map[string]NamedVineyard{}}}
			err := s.loadVineyardGeography(dir)
			if link != "https://www.google.com/maps/place/McCrea+Vineyard/" {
				if err == nil {
					t.Fatal("non-Maps source accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			e := s.vineyards.named["google-mccrea"]
			if e.Source != "google-maps" || e.LocationMethod != "google-maps" || e.UncertaintyM != 250 || e.LocationKind != "point" {
				t.Fatalf("Google source metadata lost: %+v", e)
			}
		})
	}
}

func TestRiberaSIGPAC(t *testing.T) {
	dir := t.TempDir()
	os.MkdirAll(filepath.Join(dir, "us-vineyards"), 0755)
	f := geojson.NewFeature(orb.Polygon{{{-3.8, 41.6}, {-3.79, 41.6}, {-3.79, 41.61}, {-3.8, 41.6}}})
	f.Properties = geojson.Properties{"id": "ribera-sigpac-test", "name": "", "region": "ribera", "source": "sigpac", "source_url": "https://ftp.itacyl.es/cartografia/05_SIGPAC/2025_ETRS89/Parcelario_SIGPAC_CyL_Municipios/Burgos/test.zip", "year": 2025, "usage_code": "VI", "min_display_zoom": 13}
	fc := geojson.NewFeatureCollection()
	fc.Append(f)
	save := func() {
		raw, _ := json.Marshal(fc)
		os.WriteFile(filepath.Join(dir, "us-vineyards", "ribera.geojson"), raw, 0644)
	}
	save()
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	if len(s.vineyards.features) != 1 {
		t.Fatal("anonymous parcel must not create a label")
	}
	for _, z := range []string{"12", "13", "NaN"} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("GET", "/api/us-vineyards?bbox=-3.81,41.59,-3.78,41.62&zoom="+z, nil)
		r.Header.Set("Accept-Encoding", "gzip")
		s.handleUSVineyardViewport(w, r)
		if z == "NaN" {
			if w.Code != 400 {
				t.Fatal(w.Code)
			}
			continue
		}
		var got geojson.FeatureCollection
		reader, err := gzip.NewReader(bytes.NewReader(w.Body.Bytes()))
		if err != nil {
			t.Fatal(err)
		}
		if err = json.NewDecoder(reader).Decode(&got); err != nil {
			t.Fatal(err)
		}
		reader.Close()
		want := 0
		if z == "13" {
			want = 1
		}
		if len(got.Features) != want {
			t.Fatalf("zoom %s: %d", z, len(got.Features))
		}
	}
	f.Properties["usage_code"] = "TA"
	save()
	if s.loadUSVineyards(dir) == nil {
		t.Fatal("non-vineyard use accepted")
	}
}

func TestNamedRiberaVineyardUnlocated(t *testing.T) {
	dir := t.TempDir()
	catalog := []NamedVineyard{{ID: "named-ribera-valderramiro", Name: "Pago de Valderramiro", Region: "ribera", Producer: "Emilio Moro", Source: "official", SourceURL: "https://www.emiliomoro.com/nuestros-vinos/malleolus-valderramiro/", Accessed: "2026-10-21"}}
	raw, _ := json.Marshal(catalog)
	if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	p, err := s.placeIn("vineyard:named-ribera-valderramiro", "ribera")
	if err != nil || p.Name != "Pago de Valderramiro" || p.BBox != nil {
		t.Fatalf("unexpected unlocated Ribera place: %+v %v", p, err)
	}
}

func TestNamedVineyardProducerLinks(t *testing.T) {
	for _, tc := range []struct {
		name, producerID, region string
		fail                     bool
	}{
		{"reviewed", "test-producer", "ribera", false},
		{"unknown", "unknown", "ribera", true},
		{"cross-region", "test-producer", "napa", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			write := func(name string, value any) {
				t.Helper()
				raw, err := json.Marshal(value)
				if err != nil {
					t.Fatal(err)
				}
				if err = os.WriteFile(filepath.Join(dir, name), raw, 0644); err != nil {
					t.Fatal(err)
				}
			}
			write("us-vineyards.json", []NamedVineyard{{ID: "named-reviewed", Name: "Reviewed Vineyard", Region: "ribera", ProducerID: tc.producerID, Producer: "Producer", Source: "official", SourceURL: "https://example.org/vineyard", Accessed: "2026-10-21"}})
			write("producers.json", []Producer{{ID: "test-producer", Name: "Producer", Region: tc.region, Kind: "winery"}})
			s := &Server{}
			err := s.LoadContent(dir)
			if tc.fail {
				if err == nil {
					t.Fatal("invalid producer link accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			v := s.content.views["test-producer"]
			if len(v.Vineyards) != 1 || v.Vineyards[0].ID != "named-reviewed" || v.Vineyards[0].BBox != nil {
				t.Fatalf("bad unlocated producer link: %+v", v.Vineyards)
			}
			if s.vineyards.named["named-reviewed"].ProducerID != "test-producer" {
				t.Fatal("reverse link missing")
			}
		})
	}
}

func TestNamedAnonymousVineyardAnchor(t *testing.T) {
	polygon := orb.Polygon{{{-4, 41}, {-3.99, 41}, {-3.99, 41.01}, {-4, 41.01}, {-4, 41}}}
	for _, geometry := range []orb.Geometry{polygon, orb.MultiPolygon{polygon}} {
		f := geojson.NewFeature(geometry)
		f.Properties = geojson.Properties{"id": "sigpac-test", "region": "ribera", "source": "sigpac"}
		s := &Server{vineyards: &vineyardData{features: []*geojson.Feature{f}, regions: map[string][]byte{}, provenance: map[string]interface{}{}}}
		err := s.nameVineyardGeography([]NamedVineyard{{ID: "named-test", Name: "Reviewed", Region: "ribera", GeometryIDs: []string{"sigpac-test"}}})
		if err != nil {
			t.Fatal(err)
		}
		if len(s.vineyards.features) != 2 {
			t.Fatal("missing label")
		}
		point, ok := s.vineyards.features[1].Geometry.(orb.Point)
		if !ok || !polygon.Bound().Contains(point) || s.vineyards.features[0].Properties["catalog_id"] != "named-test" {
			t.Fatal("missing linked interior anchor")
		}
	}
}

func TestItalianVineyardViewport(t *testing.T) {
	dir := t.TempDir()
	os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755)
	f := geojson.NewFeature(orb.Polygon{{{11.35, 43.5}, {11.36, 43.5}, {11.36, 43.51}, {11.35, 43.5}}})
	f.Properties = geojson.Properties{"id": "it-osm-way-1", "name": "", "region": "chianti-classico", "source": "osm", "source_url": "https://www.openstreetmap.org/way/1", "min_display_zoom": 12, "license": "ODbL-1.0"}
	fc := geojson.NewFeatureCollection()
	fc.Append(f)
	raw, _ := json.Marshal(fc)
	os.WriteFile(filepath.Join(dir, "us-vineyards/chianti-classico.geojson"), raw, 0644)
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		query string
		want  int
	}{{"bbox=11.3,43.4,11.5,43.6&zoom=12", 1}, {"bbox=11.3,43.4,11.5,43.6&zoom=11", 0}, {"bbox=7.9,44.5,8.1,44.7&zoom=12", 0}} {
		w := httptest.NewRecorder()
		s.handleUSVineyardViewport(w, httptest.NewRequest("GET", "/api/us-vineyards?"+tc.query, nil))
		var result geojson.FeatureCollection
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		if w.Code != 200 || len(result.Features) != tc.want {
			t.Fatalf("%s: %d features", tc.query, len(result.Features))
		}
	}
}

func TestRemovedPiemonteVineyardsAreNotLoaded(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	// Old generated files must not become active again on another checkout/server.
	for _, region := range []string{"barolo", "barbaresco"} {
		if err := os.WriteFile(filepath.Join(dir, "us-vineyards", region+".geojson"), []byte("obsolete data"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	var all, catalog []NamedVineyard
	if _, err := readContent("../../content/us-vineyards.json", &all); err != nil {
		t.Fatal(err)
	}
	for _, v := range all {
		if v.Region == "barolo" || v.Region == "barbaresco" {
			t.Fatalf("removed catalog entry: %s", v.ID)
		}
		// Chianti is self-contained; US entries also depend on external county datasets.
		if v.Region == "chianti-classico" {
			catalog = append(catalog, v)
		}
	}
	if len(catalog) != 35 {
		t.Fatal("missing Chianti catalog")
	}
	raw, err := json.Marshal(catalog)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	raw, err = os.ReadFile("../../content/us-vineyard-geography.geojson")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, v := range s.vineyards.named {
		if v.Region == "barolo" || v.Region == "barbaresco" {
			t.Fatalf("removed vineyard loaded: %s", v.ID)
		}
	}
	for _, region := range []string{"barolo", "barbaresco"} {
		r := httptest.NewRequest("GET", "/api/us-vineyards/"+region, nil)
		r.SetPathValue("region", region)
		w := httptest.NewRecorder()
		s.handleUSVineyards(w, r)
		if w.Code != http.StatusNotFound {
			t.Fatalf("%s download status: %d", region, w.Code)
		}
	}
	w := httptest.NewRecorder()
	s.handleUSVineyardViewport(w, httptest.NewRequest("GET", "/api/us-vineyards?bbox=7.7,44.4,8.3,44.9&zoom=16", nil))
	var fc geojson.FeatureCollection
	if err := json.Unmarshal(w.Body.Bytes(), &fc); err != nil {
		t.Fatal(err)
	}
	if w.Code != http.StatusOK || len(fc.Features) != 0 {
		t.Fatal("Piemonte vineyard viewport is not empty")
	}
}

func TestSelectedVineyardGeometry(t *testing.T) {
	polygon := geojson.NewFeature(orb.Polygon{{{1, 1}, {2, 1}, {2, 2}, {1, 1}}})
	polygon.Properties = geojson.Properties{"id": "parcel-1", "catalog_id": "vineyard-1", "min_display_zoom": 16}
	point := geojson.NewFeature(orb.Point{1.5, 1.5})
	point.Properties = geojson.Properties{"id": "vineyard-1", "location_kind": "point"}
	other := geojson.NewFeature(orb.Point{3, 3})
	other.Properties = geojson.Properties{"id": "other"}
	s := &Server{vineyards: &vineyardData{features: []*geojson.Feature{polygon, point, other}, entries: map[string][]byte{"unlocated": gz([]byte("{}"))}}}
	for _, tc := range []struct {
		id            string
		count, status int
	}{
		{"vineyard-1", 2, 200}, {"parcel-1", 1, 200}, {"missing", 0, 404}, {"unlocated", 0, 200},
	} {
		r := httptest.NewRequest("GET", "/api/us-vineyard/"+tc.id+"/geometry", nil)
		r.SetPathValue("id", tc.id)
		w := httptest.NewRecorder()
		s.handleSelectedVineyard(w, r)
		if w.Code != tc.status {
			t.Fatalf("%s: status %d", tc.id, w.Code)
		}
		if tc.status == 200 {
			var got geojson.FeatureCollection
			if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if len(got.Features) != tc.count {
				t.Fatalf("%s: got %d features", tc.id, len(got.Features))
			}
		}
	}
}

func TestVineyardTiles(t *testing.T) {
	dir := t.TempDir()
	os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755)
	f := geojson.NewFeature(orb.Polygon{{{-122.4, 38.4}, {-122.39, 38.4}, {-122.39, 38.41}, {-122.4, 38.4}}})
	f.Properties = geojson.Properties{"id": "osm-way-1", "name": "Field", "region": "sonoma", "source": "osm", "source_url": "https://www.openstreetmap.org/way/1", "center": []float64{-122.393, 38.403}}
	fc := geojson.NewFeatureCollection()
	fc.Append(f)
	raw, _ := json.Marshal(fc)
	if err := os.WriteFile(filepath.Join(dir, "us-vineyards", "sonoma.geojson"), raw, 0644); err != nil {
		t.Fatal(err)
	}
	open := func() (*Server, func(path string, header ...string) *httptest.ResponseRecorder) {
		t.Helper()
		s := &Server{}
		if err := s.loadUSVineyards(dir); err != nil {
			t.Fatal(err)
		}
		if err := s.loadVineyardTiles(dir); err != nil {
			t.Fatal(err)
		}
		h := s.Handler()
		return s, func(path string, header ...string) *httptest.ResponseRecorder {
			r := httptest.NewRequest("GET", path, nil)
			for i := 0; i < len(header); i += 2 {
				r.Header.Set(header[i], header[i+1])
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			return w
		}
	}
	x, y, _, _ := tiles.Range(14, -122.393, 38.403, -122.393, 38.403)
	tile := fmt.Sprintf("/tiles/vineyards/14/%d/%d.mvt", x, y)
	const bbox = "/api/us-vineyards?bbox=-122.41,38.39,-122.38,38.42&zoom=14"

	_, get := open()
	for _, path := range []string{tile, "/tiles/vineyards/tile.json"} {
		if w := get(path); w.Code != 404 {
			t.Errorf("%s without an archive: %d", path, w.Code)
		}
	}
	apiBefore, regionBefore := get(bbox), get("/api/us-vineyards/sonoma")
	if apiBefore.Code != 200 || regionBefore.Code != 200 {
		t.Fatal("API fallback", apiBefore.Code, regionBefore.Code)
	}

	features, hash, err := VineyardFeatures(dir, dir)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tiles.WriteVineyards(filepath.Join(dir, "vineyards.pmtiles"), features, map[string]interface{}{VineyardContentHashField: hash}); err != nil {
		t.Fatal(err)
	}
	s, get := open()
	defer s.vineyardTiles.Close()
	w := get(tile)
	h := w.Header()
	if w.Code != 200 || h.Get("Content-Type") != "application/vnd.mapbox-vector-tile" || h.Get("Content-Encoding") != "gzip" || h.Get("Cache-Control") != "public, max-age=86400" || h.Get("ETag") == "" {
		t.Fatal(w.Code, h)
	}
	layers, err := mvt.UnmarshalGzipped(w.Body.Bytes())
	if err != nil || len(layers) != 1 || layers[0].Name != "vineyards" || len(layers[0].Features) != 2 {
		t.Fatal(layers, err)
	}
	for _, etag := range []string{h.Get("ETag"), "W/" + h.Get("ETag")} {
		if w := get(tile, "If-None-Match", etag); w.Code != 304 || w.Body.Len() != 0 {
			t.Error("revalidation", etag, w.Code)
		}
	}
	for path, code := range map[string]int{
		"/tiles/vineyards/14/0/0.mvt": 204, "/tiles/vineyards/5/0/0.mvt": 204,
		"/tiles/vineyards/14/99999/0.mvt": 400, "/tiles/vineyards/x/0/0.mvt": 400, "/tiles/vineyards/30/0/0.mvt": 400,
	} {
		if w := get(path); w.Code != code || (code == 204) != (w.Header().Get("Cache-Control") != "") {
			t.Error(path, w.Code, w.Header())
		}
	}
	w = get("/tiles/vineyards/tile.json")
	var tj TileJSON
	if err := json.Unmarshal(w.Body.Bytes(), &tj); err != nil || w.Code != 200 {
		t.Fatal(w.Code, err)
	}
	if len(tj.Tiles) != 1 || tj.Tiles[0] != "/tiles/vineyards/{z}/{x}/{y}.mvt" || tj.MinZoom != 12 || tj.MaxZoom != 14 || tj.Bounds[0] != -122.4 || tj.Attribution == "" {
		t.Fatalf("%+v", tj)
	}
	if !bytes.Equal(get(bbox).Body.Bytes(), apiBefore.Body.Bytes()) || !bytes.Equal(get("/api/us-vineyards/sonoma").Body.Bytes(), regionBefore.Body.Bytes()) {
		t.Error("the archive changed the API")
	}

	// Content edited after the build is reported.
	var out bytes.Buffer
	log.SetOutput(&out)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	s.warnStaleVineyardTiles(dir)
	if out.Len() != 0 {
		t.Error("current tiles reported as stale:", out.String())
	}
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), []byte("[]"), 0644)
	s.warnStaleVineyardTiles(dir)
	if !strings.Contains(out.String(), "pipeline vineyards") {
		t.Error("stale tiles not reported")
	}

	os.WriteFile(filepath.Join(dir, "vineyards.pmtiles"), []byte("broken"), 0644)
	if err := (&Server{}).loadVineyardTiles(dir); err == nil {
		t.Error("corrupt archive accepted")
	}
}

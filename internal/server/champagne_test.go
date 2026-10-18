package server

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestChampagneData(t *testing.T) {
	dir := t.TempDir()
	sub := filepath.Join(dir, "champagne")
	os.Mkdir(sub, 0755)
	os.WriteFile(filepath.Join(sub, "index.json"), []byte(`{"communes":[{"id":"51029","status":"ready"},{"id":"10317","status":"unavailable"}]}`), 0644)
	s := &Server{}
	if err := s.loadChampagne(dir); err == nil {
		t.Fatal("must reject manifest missing parcel file")
	}
	os.WriteFile(filepath.Join(sub, "51029.json.gz"), gz([]byte(`{"type":"FeatureCollection","features":[]}`)), 0644)
	if err := s.loadChampagne(dir); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"51029", "10317", "../index", "99999"} {
		r := httptest.NewRequest("GET", "/api/champagne/"+id, nil)
		r.SetPathValue("id", id)
		w := httptest.NewRecorder()
		s.handleChampagneCommune(w, r)
		want := 404
		if id == "51029" {
			want = 200
		}
		if w.Code != want {
			t.Fatalf("%s: %d", id, w.Code)
		}
		if want == 200 && !strings.Contains(w.Body.String(), "FeatureCollection") {
			t.Fatal(w.Body.String())
		}
	}
	os.WriteFile(filepath.Join(sub, "index.json"), []byte(`{"communes":[{"id":"../bad","status":"ready"}]}`), 0644)
	if err := s.loadChampagne(dir); err == nil {
		t.Fatal("invalid id accepted")
	}
}
func TestChampagneOptional(t *testing.T) {
	s := &Server{}
	if err := s.loadChampagne(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	s.handleChampagne(w, httptest.NewRequest("GET", "/api/champagne", nil))
	if w.Code != 404 {
		t.Fatal(w.Code)
	}
}

func TestChampagneWinePlace(t *testing.T) {
	s := &Server{champagne: &champagneData{communes: map[string]champagneCommune{
		"51367": {ID: "51367", Name: "Le Mesnil-sur-Oger", BBox: [4]float64{3.9, 48.9, 4, 49}},
	}}}
	p, err := s.placeIn("commune:51367", "champagne")
	if err != nil || p.Name != "Le Mesnil-sur-Oger" || p.BBox == nil {
		t.Fatalf("%+v %v", p, err)
	}
	if _, err = s.placeIn("commune:51367", "burgundy"); err == nil {
		t.Fatal("cross-region reference accepted")
	}
	if _, err = s.resolvePlace("commune:99999"); err == nil {
		t.Fatal("unknown commune accepted")
	}
}

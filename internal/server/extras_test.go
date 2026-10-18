package server

import (
	"encoding/json"
	"net/http"
	"net/url"
	"testing"

	"winemap/internal/tiles"
)

func TestExtrasAPI(t *testing.T) {
	s := openReal(t)
	if s.ext.bx == nil || len(s.ext.lieux) == 0 || s.ext.geology == nil {
		t.Skip("no `pipeline extras` output")
	}
	h := s.Handler()

	// a village appellation lists its lieux-dits and geology
	var c ClimatResponse
	json.Unmarshal(body(t, get(t, h, "/api/climat/vosne-romanee", true)), &c)
	if len(c.LieuxDits) < 20 || len(c.Geology) == 0 {
		t.Errorf("vosne-romanee: %d lieux-dits, geology %v", len(c.LieuxDits), c.Geology)
	}
	json.Unmarshal(body(t, get(t, h, "/api/climat/romanee-conti", true)), &c)
	if len(c.Geology) == 0 || c.Geology[0].Lith != "limestone" {
		t.Errorf("romanee-conti geology %v", c.Geology)
	}

	var id string
	for _, l := range s.ext.lieux {
		if l.Name == "En Champs" && l.Commune == "Gevrey-Chambertin" {
			id = l.ID
		}
	}
	var ld LieuDitResponse
	rec := get(t, h, "/api/lieudit/"+url.PathEscape(id), true)
	json.Unmarshal(body(t, rec), &ld)
	if rec.Code != http.StatusOK || ld.MainName != "Gevrey-Chambertin" || ld.ElevMean == 0 {
		t.Errorf("lieu-dit %s: %d %+v", id, rec.Code, ld)
	}
	if rec := get(t, h, "/api/lieudit/nope", false); rec.Code != http.StatusNotFound {
		t.Errorf("unknown lieu-dit: %d", rec.Code)
	}

	var bf bordeauxFile
	json.Unmarshal(body(t, get(t, h, "/api/bordeaux", true)), &bf)
	if len(bf.Chateaux) != 191 || bf.Chateaux[0].Rank == "" {
		t.Errorf("bordeaux: %d châteaux", len(bf.Chateaux))
	}
	var gf geologyFile
	json.Unmarshal(body(t, get(t, h, "/api/geology", false)), &gf)
	if len(gf.Legend) < 100 || len(gf.Liths) == 0 || gf.Climats != nil {
		t.Errorf("geology: %d units, climats in payload %v", len(gf.Legend), gf.Climats != nil)
	}

	// vector tiles of each layer, and their tile.json
	at := func(lon, lat float64, z uint8) string {
		wx, wy := tiles.LonLatToWorld(lon, lat)
		n := float64(uint32(1) << z)
		return "/" + itoa(int(z)) + "/" + itoa(int(wx*n)) + "/" + itoa(int(wy*n)) + ".mvt"
	}
	for name, p := range map[string]string{
		"lieuxdits": at(4.95, 47.16, 14), "geology": at(4.95, 47.16, 12),
		"hydro": at(4.87, 47.0, 10), "bordeaux": at(-0.77, 45.2, 10),
	} {
		rec := get(t, h, "/tiles/"+name+p, false)
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "application/vnd.mapbox-vector-tile" {
			t.Errorf("%s tile %s: %d", name, p, rec.Code)
		}
		var tj TileJSON
		json.Unmarshal(body(t, get(t, h, "/tiles/"+name+"/tile.json", false)), &tj)
		if len(tj.Tiles) != 1 || tj.MaxZoom != 14 {
			t.Errorf("%s tile.json %+v", name, tj)
		}
	}
	if rec := get(t, h, "/tiles/slope/14/0/0", false); rec.Code == http.StatusNotFound {
		t.Errorf("slope route lost")
	}

	// search reaches châteaux, Bordeaux appellations and lieux-dits
	for q, want := range map[string]string{"lafite": "chateau", "pauillac": "bx", "포이약": "bx", "en champs": "lieudit"} {
		r := s.Search(q, 5)
		if len(r) == 0 || r[0].Type != want || r[0].BBox == nil {
			t.Errorf("search %q: %+v", q, r)
		}
	}
	// Burgundy names still come first
	if r := s.Search("chambertin", 1); len(r) == 0 || r[0].Type != "" {
		t.Errorf("chambertin: %+v", r)
	}
}

func itoa(v int) string {
	b, _ := json.Marshal(v)
	return string(b)
}

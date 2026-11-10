package server

import (
	"compress/gzip"
	"encoding/json"
	"fmt"
	"image/color"
	"image/png"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/paulmach/orb/encoding/mvt"
	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

const buildDir = "../../.data/build"

func openReal(t *testing.T) *Server {
	t.Helper()
	if _, err := os.Stat(filepath.Join(buildDir, "climats.json")); err != nil {
		t.Skip("no build output; run the pipeline first")
	}
	web := t.TempDir()
	os.WriteFile(filepath.Join(web, "index.html"), []byte("<!doctype html><title>app</title>"), 0o644)
	os.MkdirAll(filepath.Join(web, "assets"), 0o755)
	os.WriteFile(filepath.Join(web, "assets", "a.js"), []byte("1"), 0o644)
	s, err := Open(buildDir, web)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.Close)
	return s
}

func get(t *testing.T, h http.Handler, path string, gz bool) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest("GET", path, nil)
	if gz {
		req.Header.Set("Accept-Encoding", "gzip")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func body(t *testing.T, rec *httptest.ResponseRecorder) []byte {
	t.Helper()
	if rec.Header().Get("Content-Encoding") == "gzip" {
		zr, err := gzip.NewReader(rec.Body)
		if err != nil {
			t.Fatal(err)
		}
		b, _ := io.ReadAll(zr)
		return b
	}
	return rec.Body.Bytes()
}

func TestIndexAndClimat(t *testing.T) {
	s := openReal(t)
	h := s.Handler()
	for _, gz := range []bool{true, false} {
		rec := get(t, h, "/api/climats", gz)
		var idx Index
		if err := json.Unmarshal(body(t, rec), &idx); err != nil || len(idx.Entries) < 800 {
			t.Fatalf("index gz=%v: %v (%d entries)", gz, err, len(idx.Entries))
		}
	}
	req := httptest.NewRequest("GET", "/api/climats", nil)
	req.Header.Set("If-None-Match", s.indexETag)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotModified {
		t.Fatalf("etag: %d", rec.Code)
	}

	rec = get(t, h, "/api/climat/corton", true)
	var c ClimatResponse
	if err := json.Unmarshal(body(t, rec), &c); err != nil {
		t.Fatal(err)
	}
	if c.Grade != "grand" || len(c.Children) != 24 {
		t.Fatalf("corton grade %s children %d", c.Grade, len(c.Children))
	}
	rec = get(t, h, "/api/climat/gevrey-chambertin-premier-cru-clos-saint-jacques", false)
	json.Unmarshal(body(t, rec), &c)
	if c.ParentName != "Gevrey-Chambertin 1er Cru" {
		t.Fatalf("parent name %q", c.ParentName)
	}
	if rec := get(t, h, "/api/climat/nope", false); rec.Code != 404 {
		t.Fatalf("unknown: %d", rec.Code)
	}
}

func TestSearch(t *testing.T) {
	s := openReal(t)
	cases := map[string]string{
		"romanee conti":      "romanee-conti",
		"Romanée-Conti":      "romanee-conti",
		"chambertin":         "chambertin",
		"clos vougeot":       "clos-de-vougeot",
		"clos saint jacques": "gevrey-chambertin-premier-cru-clos-saint-jacques",
		"les clos":           "chablis-grand-cru-les-clos",
		"montrachet":         "montrachet",
	}
	for q, want := range cases {
		res := s.Search(q, 5)
		if len(res) == 0 || res[0].ID != want {
			t.Errorf("search %q: top %v, want %s", q, res, want)
		}
	}
	if len(s.Search("  ", 5)) != 0 {
		t.Error("blank query matched")
	}
	rec := get(t, s.Handler(), "/api/search?q=musigny&limit=3", false)
	var r struct{ Results []Result }
	json.Unmarshal(body(t, rec), &r)
	if len(r.Results) != 3 || r.Results[0].ID != "musigny" {
		t.Fatalf("api search %+v", r.Results)
	}
}

func TestTilesHTTP(t *testing.T) {
	s := openReal(t)
	h := s.Handler()
	// Romanée-Conti z14
	wx, wy := tiles.LonLatToWorld(s.byID["romanee-conti"].Center[0], s.byID["romanee-conti"].Center[1])
	x, y := int(wx*(1<<14)), int(wy*(1<<14))
	rec := get(t, h, pathf("/tiles/climats", 14, x, y, "mvt"), true)
	if rec.Code != 200 || rec.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("vector %d %v", rec.Code, rec.Header())
	}
	layers, err := mvt.UnmarshalGzipped(rec.Body.Bytes())
	if err != nil || len(layers) == 0 {
		t.Fatalf("mvt: %v", err)
	}
	if rec := get(t, h, pathf("/tiles/climats", 14, 0, 0, "mvt"), false); rec.Code != 204 {
		t.Fatalf("empty vector tile: %d", rec.Code)
	}
	if rec := get(t, h, "/tiles/climats/3/9/0.mvt", false); rec.Code != 400 {
		t.Fatalf("bad tile: %d", rec.Code)
	}
	// Terrain z14 is not stored: it must be synthesised from z13.
	for _, z := range []int{13, 14, 15} {
		n := float64(int(1) << z)
		rec := get(t, h, pathf("/tiles/terrain", z, int(wx*n), int(wy*n), "png"), false)
		if rec.Code != 200 || rec.Header().Get("Content-Type") != "image/png" {
			t.Fatalf("terrain z%d: %d", z, rec.Code)
		}
		v, size, err := tiles.DecodeTerrarium(rec.Body.Bytes())
		if err != nil || size != tiles.TerrainSize {
			t.Fatal(err, size)
		}
		px := int((wx*n - float64(int(wx*n))) * float64(size))
		py := int((wy*n - float64(int(wy*n))) * float64(size))
		if hgt := v[py*size+px]; hgt < 250 || hgt > 285 {
			t.Errorf("terrain z%d elevation %.1f", z, hgt)
		}
	}
	rec = get(t, h, "/tiles/terrain/tile.json", false)
	var tj TileJSON
	json.Unmarshal(body(t, rec), &tj)
	if tj.Encoding != "terrarium" || tj.MaxZoom != 13 || tj.TileSize != 512 {
		t.Fatalf("tilejson %+v", tj)
	}
}

func TestStatic(t *testing.T) {
	s := openReal(t)
	h := s.Handler()
	if rec := get(t, h, "/some/route", false); rec.Code != 404 {
		t.Fatalf("unknown route %d", rec.Code)
	}
	if rec := get(t, h, "/assets/a.js", false); rec.Code != 200 || rec.Header().Get("Cache-Control") == "no-cache" {
		t.Fatalf("asset %d %v", rec.Code, rec.Header())
	}
	if rec := get(t, h, "/assets/a.js", true); rec.Header().Get("Content-Encoding") != "gzip" || string(body(t, rec)) != "1" || rec.Header().Get("Content-Type") != "text/javascript; charset=utf-8" {
		t.Fatalf("gzip asset %v %q", rec.Header(), body(t, rec))
	}
	if rec := get(t, h, "/fonts/Nope/0-255.pbf", false); rec.Code != 404 {
		t.Fatalf("missing glyph: %d", rec.Code)
	}
	if rec := get(t, h, "/etc/passwd", false); rec.Code != 404 {
		t.Fatalf("traversal served %q", rec.Body.String())
	}
}

func TestBordeauxTerrainHTTP(t *testing.T) {
	if _, err := os.Stat(filepath.Join(buildDir, "bordeaux-terrain.pmtiles")); os.IsNotExist(err) {
		t.Skip("build Bordeaux terrain first")
	}
	h := openReal(t).Handler()
	for _, z := range []int{13, 15} {
		height := func(lon, lat float64) float32 {
			t.Helper()
			wx, wy := tiles.LonLatToWorld(lon, lat)
			n := float64(int(1) << z)
			x, y := int(wx*n), int(wy*n)
			r := get(t, h, pathf("/tiles/bordeaux-terrain", z, x, y, "png"), false)
			if r.Code != http.StatusOK {
				t.Fatalf("Bordeaux terrain z%d: HTTP %d", z, r.Code)
			}
			v, size, err := tiles.DecodeTerrarium(r.Body.Bytes())
			if err != nil || size != tiles.TerrainSize {
				t.Fatalf("Bordeaux Terrarium: size %d, error %v", size, err)
			}
			px := int((wx*n - float64(x)) * float64(size))
			py := int((wy*n - float64(y)) * float64(size))
			return v[py*size+px]
		}
		upper, lower := height(-0.155, 44.894), height(-0.152, 44.892)
		if lower <= 0 || upper-lower < 8 {
			t.Errorf("Saint-Émilion z%d: expected plateau above slope, got %.1f m and %.1f m", z, upper, lower)
		}
	}
}

// TestOverzoomSynthetic checks the crop arithmetic on a gradient tile.
func TestOverzoomSynthetic(t *testing.T) {
	dir := t.TempDir()
	v := make([]float32, tiles.TerrainSize*tiles.TerrainSize)
	for r := 0; r < tiles.TerrainSize; r++ {
		for c := 0; c < tiles.TerrainSize; c++ {
			v[r*tiles.TerrainSize+c] = float32(c) // elevation = column
		}
	}
	png, _ := tiles.EncodeTerrarium(v)
	w, _ := tiles.NewWriter(dir, pmtiles.Png, pmtiles.NoCompression)
	w.Add(tiles.Tile{Z: 5, X: 16, Y: 11}, png)
	w.Finish(filepath.Join(dir, "terrain.pmtiles"))
	r, err := tiles.OpenReader(filepath.Join(dir, "terrain.pmtiles"))
	if err != nil {
		t.Fatal(err)
	}
	s := terrainArchive{Reader: r, overzoom: newLRU(4)}
	// z7 tile x=67 is the 4th of 4 columns (16*4+3): columns 384..511.
	data, err := s.tile(7, 67, 44)
	if err != nil || data == nil {
		t.Fatal(err)
	}
	out, size, _ := tiles.DecodeTerrarium(data)
	first, last := out[0], out[size-1]
	if first < 383 || first > 385 || last < 510 || last > 512 {
		t.Fatalf("overzoom crop %v..%v", first, last)
	}
	if d, _ := s.tile(7, 0, 0); d != nil {
		t.Fatal("tile outside the archive synthesised")
	}
}

func pathf(prefix string, z, x, y int, ext string) string {
	return fmt.Sprintf("%s/%d/%d/%d.%s", prefix, z, x, y, ext)
}

func TestSearchKoreanAndTypos(t *testing.T) {
	s := openReal(t)
	cases := map[string]string{
		"쥬브레":           "gevrey-chambertin",
		"주브레 샹베르탱":      "gevrey-chambertin",
		"주브레 샹베르탕":      "gevrey-chambertin", // one syllable off
		"꼬르똥":           "corton",            // tense consonants
		"몽라쉐":           "montrachet",
		"로마네꽁띠":         "romanee-conti",
		"뫼르소":           "meursault",
		"레 클로":          "chablis-grand-cru-les-clos",
		"chambertan":    "chambertin",
		"musigy":        "musigny",
		"romanee conty": "romanee-conti",
		"meursalt":      "meursault",
	}
	for q, want := range cases {
		res := s.Search(q, 5)
		if len(res) == 0 || res[0].ID != want {
			t.Errorf("search %q: top %v, want %s", q, res, want)
		}
	}
	if r := s.Search("뮈지니", 1); len(r) == 0 || r[0].Ko != "뮈지니" {
		t.Errorf("korean reading not returned: %v", r)
	}
	// the served index carries the readings
	var idx Index
	json.Unmarshal(body(t, get(t, s.Handler(), "/api/climats", true)), &idx)
	n := 0
	for _, e := range idx.Entries {
		if e.Ko != "" {
			n++
		}
	}
	if n < 80 {
		t.Errorf("index has %d korean readings", n)
	}
}

// Every premier cru reading must name a climat that exists, otherwise a
// typo silently drops it.
func TestKoClimatsKeysExist(t *testing.T) {
	s := openReal(t)
	have := map[string]bool{}
	for _, e := range s.index.Entries {
		if e.Grade == "premier" && e.Climat != "" {
			have[e.Climat] = true
		}
	}
	for k := range koClimats {
		if !have[k] {
			t.Errorf("koClimats key %q is not a premier cru climat", k)
		}
	}
	for q, want := range map[string]string{"레 자무뢰즈": "Les Amoureuses", "클로 생 자크": "Clos Saint-Jacques", "푸르숌": "Fourchaume"} {
		if r := s.Search(q, 3); len(r) == 0 || !strings.Contains(r[0].Name, want) {
			t.Errorf("search %q: %v, want %s", q, r, want)
		}
	}
}

func TestParseLabel(t *testing.T) {
	s := openReal(t)
	type want struct {
		id    string // "" = no single match
		roles string // part roles, joined
		note  string // substring of some note
	}
	cases := map[string]want{
		"Gevrey-Chambertin 1er Cru Les Cazetiers 2019": {"gevrey-chambertin-premier-cru-les-cazetiers", "village grade climat year", "마을 이름 + 1er Cru + 클리마"},
		"Gevrey-Chambertin Les Cazetiers":              {"gevrey-chambertin-premier-cru-les-cazetiers", "village climat", "1er Cru 표기가 없습니다"},
		"Gevrey-Chambertin":                            {"gevrey-chambertin", "appellation", "그랑 크뤼가 아니라 마을 등급"},
		"Gevrey-Chambertin Premier Cru":                {"gevrey-chambertin-premier-cru", "appellation grade", "클리마 이름 없이"},
		"Chambertin Grand Cru":                         {"chambertin", "climat grade", "마을 이름 없이"},
		"Chablis Grand Cru Les Clos":                   {"chablis-grand-cru-les-clos", "appellation grade climat", "7개 클리마"},
		"Chablis":                                      {"chablis", "appellation", "빌라주"},
		"Chablis Grand Cru":                            {"chablis-grand-cru", "appellation grade", ""},
		"Clos Vougeot Grand Cru 2015":                  {"clos-de-vougeot", "climat grade year", ""},
		"Corton Bressandes Grand Cru":                  {"corton-les-bressandes", "climat grade", "그 안의 클리마"},
		"Meursault 1er Cru Perrières":                  {"meursault-premier-cru-perrieres", "village grade climat", ""},
		"Bourgogne Pinot Noir":                         {"bourgogne", "appellation term", "레지오날"},
		"Vosne-Romanée Vieilles Vignes":                {"vosne-romanee", "appellation term", ""},
		"Puligny-Montrachet Les Enseignères":           {"puligny-montrachet", "appellation lieudit", "리외디(이름 있는 밭)입니다"},
		"Gevrey-Chambertin En Champs":                  {"gevrey-chambertin", "appellation lieudit", "En Champs는 Gevrey-Chambertin의 리외디"},
		"Vosne-Romanée Aux Réas 2020":                  {"vosne-romanee", "appellation lieudit year", "리외디"},
		"Bourgogne Hautes Côtes de Nuits":              {"bourgogne-hautes-cotes-de-nuits", "appellation", "레지오날"},
		"Château Lafite Rothschild Pauillac 2010":      {"", "chateau appellation year", "1855 메독 1등급"},
		"Château Margaux Premier Grand Cru Classé":     {"", "chateau grade", "샤토 위치는 Margaux"},
		"Saint-Emilion Grand Cru":                      {"", "appellation", "코뮌 단위 AOC"},
		"Pessac-Léognan":                               {"", "appellation", "보르도 코뮌"},
		"Charmes":                                      {"", "climat", "여러 곳"},
		"Domaine Leroy Appellation Contrôlée":          {"", "unknown", "찾지 못했습니다"},
	}
	for q, w := range cases {
		r := s.ParseLabel(q)
		id := ""
		if r.Match != nil {
			id = r.Match.ID
		}
		var roles []string
		for _, p := range r.Parts {
			roles = append(roles, p.Role)
		}
		notes := strings.Join(r.Notes, " | ")
		if id != w.id || strings.Join(roles, " ") != w.roles || !strings.Contains(notes, w.note) {
			t.Errorf("%q: got %s [%s] %s; want %s [%s] …%s…", q, id, strings.Join(roles, " "), notes, w.id, w.roles, w.note)
		}
	}
	if r := s.ParseLabel("Vosne-Romanée"); len(r.LieuxDits) < 20 || !strings.Contains(strings.Join(r.Notes, " "), "리외디") {
		t.Errorf("village lieux-dits: %d %v", len(r.LieuxDits), r.Notes)
	}
	if r := s.ParseLabel("Château Lafite Rothschild Pauillac 2010"); r.Chateau == nil || r.Chateau.AOC != "bx-pauillac" || r.Bordeaux == nil || r.Bordeaux.ID != "bx-pauillac" {
		t.Errorf("lafite: %+v %+v", r.Chateau, r.Bordeaux)
	}
	if r := s.ParseLabel("Saint-Emilion Grand Cru"); r.Bordeaux == nil || r.Bordeaux.ID != "bx-saint-emilion-grand-cru" {
		t.Errorf("saint-emilion grand cru: %+v", r.Bordeaux)
	}
	if r := s.ParseLabel("Charmes"); len(r.Candidates) < 2 {
		t.Errorf("Charmes candidates: %v", r.Candidates)
	}
	rec := get(t, s.Handler(), "/api/label?q="+url.QueryEscape("Musigny Grand Cru"), false)
	var r LabelResult
	if err := json.Unmarshal(body(t, rec), &r); err != nil || r.Match == nil || r.Match.ID != "musigny" {
		t.Fatalf("api label: %v %+v", err, r)
	}
}

func TestProfileAndAnalysisTiles(t *testing.T) {
	s := openReal(t)
	if s.dem == nil {
		t.Skip("no DEM store")
	}
	h := s.Handler()
	// west to east across Romanée-Conti: the Côte falls to the east
	rec := get(t, h, "/api/profile?from=4.935,47.1616&to=4.97,47.1616", true)
	var p Profile
	if err := json.Unmarshal(body(t, rec), &p); err != nil || len(p.Points) < 100 {
		t.Fatalf("profile: %v %d points", err, len(p.Points))
	}
	if p.Length < 2550 || p.Length > 2750 {
		t.Errorf("length %v", p.Length)
	}
	first, last := p.Points[0], p.Points[len(p.Points)-1]
	if first.Elev < last.Elev+50 {
		t.Errorf("expected the slope down to the east: %v → %v", first.Elev, last.Elev)
	}
	// the line crosses Romanée-Conti, with La Romanée to its west
	ids := map[string]bool{}
	prevTo := 0.0
	for _, sg := range p.Segments {
		ids[sg.ID] = true
		if sg.From != prevTo || sg.To <= sg.From {
			t.Errorf("segments not contiguous: %+v", p.Segments)
			break
		}
		prevTo = sg.To
	}
	if !ids["romanee-conti"] || prevTo != p.Length {
		t.Errorf("segments: %+v", p.Segments)
	}
	for _, bad := range []string{"from=4.9&to=4.95,47.1", "from=1,45&to=4.9,47.1", "from=nan,1&to=4.9,47.1"} {
		if rec := get(t, h, "/api/profile?"+bad, false); rec.Code != http.StatusBadRequest {
			t.Errorf("%s: %d", bad, rec.Code)
		}
	}

	// z14 tile over Vosne-Romanée
	x, y := lonLatTile(4.957, 47.159, 14)
	for _, kind := range []string{"slope", "aspect"} {
		rec := get(t, h, pathf("/tiles/"+kind, 14, x, y, "png"), false)
		if rec.Code != 200 || rec.Header().Get("Content-Type") != "image/png" {
			t.Fatalf("%s tile: %d", kind, rec.Code)
		}
		img, err := png.Decode(rec.Body)
		if err != nil {
			t.Fatal(err)
		}
		painted, east := 0, 0
		for py := 0; py < 256; py += 4 {
			for px := 0; px < 256; px += 4 {
				c := color.NRGBAModel.Convert(img.At(px, py)).(color.NRGBA)
				if c.A > 0 {
					painted++
					if c == aspectColors[2] || c == aspectColors[3] {
						east++
					}
				}
			}
		}
		if painted < 500 {
			t.Errorf("%s: only %d painted samples", kind, painted)
		}
		if kind == "aspect" && east*2 < painted {
			t.Errorf("aspect: %d of %d east/south-east, want most", east, painted)
		}
	}
	if rec := get(t, h, "/tiles/slope/8/132/90.png", false); rec.Code != http.StatusBadRequest {
		t.Errorf("z8 slope: %d", rec.Code)
	}
	if rec := get(t, h, "/tiles/other/14/1/1.png", false); rec.Code != http.StatusNotFound {
		t.Errorf("unknown kind: %d", rec.Code)
	}
}

func lonLatTile(lon, lat float64, z int) (int, int) {
	n := math.Exp2(float64(z))
	x := int((lon + 180) / 360 * n)
	r := lat * math.Pi / 180
	y := int((1 - math.Log(math.Tan(r)+1/math.Cos(r))/math.Pi) / 2 * n)
	return x, y
}

func BenchmarkSlopeTile(b *testing.B) {
	s, err := Open(buildDir, "")
	if err != nil || s.dem == nil {
		b.Skip("no data")
	}
	x, y := lonLatTile(4.957, 47.159, 14)
	for i := 0; i < b.N; i++ {
		s.renderAnalysis(tiles.Tile{Z: 14, X: uint32(x), Y: uint32(y)}, slopeColor)
	}
}

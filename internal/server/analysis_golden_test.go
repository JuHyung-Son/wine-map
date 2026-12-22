package server

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"winemap/internal/dem"
	"winemap/internal/l93"
)

// analysisGolden is read by deploy/cloudflare-tiles/test/analysis.test.ts,
// which holds the tile Worker to the answers of this server. After changing
// the rendering: UPDATE_GOLDEN=1 go test ./internal/server -run TestAnalysisGolden
const analysisGolden = "../../deploy/cloudflare-tiles/test/analysis-golden.json"

type goldenTile struct {
	Path         string `json:"path"`
	Status       int    `json:"status"`
	CacheControl string `json:"cacheControl,omitempty"`
	ContentType  string `json:"contentType,omitempty"`
	PNG          []byte `json:"png,omitempty"`
}

// goldenGrid has the same files and elevations as goldenGrid in
// deploy/cloudflare-tiles/test/fixtures.ts. {170, 1335} is missing on purpose.
var goldenGrid = map[dem.Key]func(gi, gj int) int{
	{TX: 169, TY: 1336}: goldenBowls, // Côte de Nuits
	{TX: 170, TY: 1336}: goldenBowls,
	{TX: 169, TY: 1335}: goldenBowls,
	{TX: 168, TY: 1289}: func(_, _ int) int { return 1234 },                                 // northern Rhône, flat
	{TX: 154, TY: 1379}: func(gi, gj int) int { return 40*(gi%1000) - 13*(gj%1000) - 9000 }, // Champagne, steep plane below and above sea level
}

// goldenBowls has every slope class and direction, cliffs between bowls,
// roughness, level squares and missing cells.
func goldenBowls(gi, gj int) int {
	if gi%97 == 0 && gj%89 < 3 {
		return int(dem.NoData)
	}
	if (gi/400+gj/400)%5 == 0 {
		return 2500
	}
	u, v := gi%400-200, gj%400-200
	return (u*u+v*v)/14 + (gi*7+gj*13)%5 - 3000
}

func goldenPaths() []string {
	var out []string
	add := func(x, y float64, zooms ...int) {
		lon, lat := l93.ToLonLat(x, y)
		for _, z := range zooms {
			tx, ty := lonLatTile(lon, lat, z)
			out = append(out, pathf("/tiles/slope", z, tx, ty, "png"), pathf("/tiles/aspect", z, tx, ty, "png"))
		}
	}
	add(850000, 6675000, 10, 12, 14, 16) // where the three files and the missing one meet
	add(847500, 6677500, 11, 13, 15)     // inside one file
	add(842500, 6442500, 14)             // flat
	add(772500, 6892500, 12, 16)         // steep, 49° N
	return append(out,
		"/tiles/slope/14/8418/5752",        // no extension
		"/tiles/slope/14/2621/6333.png",    // Napa: outside the grid
		"/tiles/aspect/10/941/614.png",     // Australia
		"/tiles/slope/10/0/1023.png",       // corner of the projection
		"/tiles/slope/9/262/179.png",       // below the zoom range
		"/tiles/aspect/17/67339/46110.png", // above it
		"/tiles/slope/14/16384/0.png",
		"/tiles/aspect/14/x/0.png",
	)
}

func renderGolden(t testing.TB, dir string, paths []string) []goldenTile {
	t.Helper()
	store, err := dem.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{dem: store, slopeCache: newLRU(512), aspectCache: newLRU(512)}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /tiles/{kind}/{z}/{x}/{y}", s.handleAnalysis)
	out := make([]goldenTile, 0, len(paths))
	for _, p := range paths {
		req := httptest.NewRequest("GET", p, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		g := goldenTile{Path: p, Status: rec.Code, CacheControl: rec.Header().Get("Cache-Control"), ContentType: rec.Header().Get("Content-Type")}
		if rec.Code == http.StatusOK {
			g.PNG = rec.Body.Bytes()
		}
		out = append(out, g)
	}
	return out
}

func TestAnalysisGolden(t *testing.T) {
	dir := t.TempDir()
	for k, elevation := range goldenGrid {
		v := make([]int16, dem.Size*dem.Size)
		for i := range v {
			v[i] = int16(elevation(k.TX*dem.Size+i%dem.Size, k.TY*dem.Size-i/dem.Size))
		}
		if err := dem.WriteTile(dir, k, v); err != nil {
			t.Fatal(err)
		}
	}
	got := renderGolden(t, dir, goldenPaths())
	if os.Getenv("UPDATE_GOLDEN") != "" {
		raw, err := json.MarshalIndent(got, "", " ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(analysisGolden, append(raw, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	raw, err := os.ReadFile(analysisGolden)
	if err != nil {
		t.Fatal(err)
	}
	var want []goldenTile
	if err := json.Unmarshal(raw, &want); err != nil {
		t.Fatal(err)
	}
	if len(got) != len(want) {
		t.Fatalf("%d tiles, the golden file has %d", len(got), len(want))
	}
	for i, w := range want {
		g := got[i]
		// Pixels, not bytes: another Go version may compress differently.
		same := g.Path == w.Path && g.Status == w.Status && g.CacheControl == w.CacheControl && g.ContentType == w.ContentType
		if same && w.PNG != nil {
			same = bytes.Equal(pngPixels(t, g.PNG), pngPixels(t, w.PNG))
		}
		if !same {
			t.Errorf("%s differs from the golden file; the Worker has to change with it", g.Path)
		}
	}
}

func pngPixels(t *testing.T, data []byte) []byte {
	t.Helper()
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	return img.(*image.NRGBA).Pix
}

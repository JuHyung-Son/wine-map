package ign

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestExternalMapsCache(t *testing.T) {
	for id, provider := range mapProviders {
		t.Run(id, func(t *testing.T) {
			t.Setenv("LINZ_BASEMAPS_KEY", "test-key") // without it nz-imagery is world imagery
			p := New(t.TempDir())
			p.Delays = nil
			calls := 0
			fail := false
			p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				if r.URL.Scheme+"://"+r.URL.Host != provider.host {
					t.Fatalf("unexpected origin %s", r.URL)
				}
				if id == "it-toscana-imagery" && r.URL.Query().Get("map") != "owsofc_rt" {
					t.Fatal("lost WMS endpoint query")
				}
				if id == "es-plan" || id == "galicia-plan" {
					q := r.URL.Query()
					if r.URL.Path != "/wmts/ign-base" || q.Get("SERVICE") != "WMTS" || q.Get("REQUEST") != "GetTile" || q.Get("LAYER") != "IGNBaseTodo" || q.Get("TILEMATRIXSET") != "GoogleMapsCompatible" || q.Get("FORMAT") != "image/jpeg" {
						t.Fatalf("bad WMTS: %s", r.URL)
					}
				} else if id == "es-imagery" {
					q := r.URL.Query()
					if r.URL.Path != "/wmts/pnoa-ma" || q.Get("SERVICE") != "WMTS" || q.Get("REQUEST") != "GetTile" || q.Get("LAYER") != "OI.OrthoimageCoverage" || q.Get("STYLE") != "default" || q.Get("TILEMATRIXSET") != "GoogleMapsCompatible" || q.Get("FORMAT") != "image/jpeg" {
						t.Fatalf("bad WMTS: %s", r.URL)
					}
				} else if provider.layer != "" {
					if r.URL.Query().Get("FORMAT") != provider.ctype {
						t.Fatalf("bad WMS format: %s", r.URL)
					}
					if r.URL.Query().Get("LAYERS") != provider.layer || r.URL.Query().Get("BBOX") != "-20037508.342789244,-20037508.342789244,20037508.342789244,20037508.342789244" {
						t.Fatalf("bad WMS: %s", r.URL)
					}
				} else if !strings.HasPrefix(r.URL.Path, provider.path+"/0/0/0") {
					t.Fatalf("bad XYZ: %s", r.URL)
				}
				status := 200
				if fail {
					status = 503
				}
				return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {provider.ctype}}, Body: io.NopCloser(strings.NewReader("tile"))}, nil
			})}
			mux := http.NewServeMux()
			p.Routes(mux)
			request := func(want string) {
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+id+"/0/0/0", nil))
				if w.Code != 200 || w.Body.String() != "tile" || w.Header().Get("X-Cache") != want {
					t.Fatalf("%d %s %v", w.Code, w.Body, w.Header())
				}
				if w.Header().Get("Cache-Control") != "public, max-age=2592000" || w.Header().Get("Content-Type") != provider.ctype {
					t.Fatalf("bad headers: %v", w.Header())
				}
			}
			request("miss")
			request("hit")
			if calls != 1 {
				t.Fatalf("cache made %d requests", calls)
			}
			p.TTL = -time.Second
			fail = true
			request("stale")
		})
	}
}

func TestExternalMapsRejectInvalid(t *testing.T) {
	p := New(t.TempDir())
	p.Client = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		t.Fatal("invalid request reached upstream")
		return nil, nil
	})}
	mux := http.NewServeMux()
	p.Routes(mux)
	for _, path := range []string{
		"italy-plan/20/0/0", "italy-plan/12/0/0", "au-plan/20/0/0", "au-plan/12/2138/1479",
		"au-plan/10/540/368", "it-alto-adige-imagery/20/0/0", "it-alto-adige-imagery/12/0/0", "it-piemonte-imagery/19/0/0", "it-piemonte-imagery/12/0/0", "it-toscana-imagery/12/0/0",
		"it-toscana-imagery/0/0/0.jpg", "it-piemonte-imagery/0/0/0.png",
		"italy-terrain/12/2138/1479", "ribera-terrain/10/501/381", "galicia-terrain/10/486/378", "rioja-terrain/10/505/378",
		"cat-terrain/10/514/383", "galicia-plan/10/0/0", "es-plan/10/0/0", "es-imagery/10/0/0",
		"nz-plan/12/2262/2460", "za-plan/12/4026/2565", "nz-imagery/12/2262/2460", "nz-imagery/20/0/0",
		"unknown/0/0/0", "world/20/0/0", "world/1/2/0", "world/1/0/-1",
		"world/x/0/0", "cat-plan/10/0/0", "us-imagery/10/0/0",
	} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+path, nil))
		if w.Code != 404 {
			t.Fatalf("%s: %d", path, w.Code)
		}
	}
}

func TestGaliciaMaps(t *testing.T) {
	// Rías Baixas, west of the previous Spanish basemap extent.
	for _, id := range []string{"galicia-plan", "es-imagery"} {
		t.Run(id, func(t *testing.T) {
			p := New(t.TempDir())
			p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				if q := r.URL.Query(); id == "galicia-plan" && (q.Get("TILEMATRIX") != "10" || q.Get("TILECOL") != "486" || q.Get("TILEROW") != "378") {
					t.Fatalf("wrong Galicia XYZ: %s", r.URL)
				}
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {mapProviders[id].ctype}}, Body: io.NopCloser(strings.NewReader("tile"))}, nil
			})}
			mux := http.NewServeMux()
			p.Routes(mux)
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+id+"/10/486/378", nil))
			if w.Code != 200 || w.Body.String() != "tile" {
				t.Fatalf("status %d", w.Code)
			}
		})
	}
}

func TestOSMPlanIdentityAndXYZ(t *testing.T) {
	// Italy (Piemonte), Great Southern WA (Mount Barker), Blenheim and Stellenbosch.
	for id, tile := range map[string]string{"italy-plan": "12/2138/1479", "au-plan": "12/3386/2468", "nz-plan": "12/4026/2565", "za-plan": "12/2262/2460"} {
		t.Run(id, func(t *testing.T) {
			p := New(t.TempDir())
			p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				if r.URL.String() != "https://tile.openstreetmap.org/"+tile+".png" {
					t.Fatalf("wrong plan tile: %s", r.URL)
				}
				if r.Referer() != "https://winegis.com/" || r.UserAgent() != "WineGIS/1.0 (+https://winegis.com/contact)" {
					t.Fatal("missing service identity / original referrer")
				}
				if r.Header.Get("Cache-Control") != "" || r.Header.Get("Pragma") != "" {
					t.Fatal("must not bypass upstream caches")
				}
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/png"}}, Body: io.NopCloser(strings.NewReader("plan tile"))}, nil
			})}
			mux := http.NewServeMux()
			p.Routes(mux)
			for _, want := range []string{"miss", "hit"} {
				r := httptest.NewRequest("GET", "/ign/maps/"+id+"/"+tile, nil)
				r.Header.Set("Referer", "https://winegis.com/?scene=private-page-state")
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, r)
				if w.Code != 200 || w.Header().Get("X-Cache") != want {
					t.Fatalf("%d %s", w.Code, w.Header().Get("X-Cache"))
				}
			}
		})
	}
}

func TestImageryIgnoresCachedPNG(t *testing.T) {
	for _, id := range []string{"es-imagery", "cat-imagery", "it-piemonte-imagery"} {
		t.Run(id, func(t *testing.T) {
			p := New(t.TempDir())
			p.write("maps/"+id+"/0/0/0", []byte("old png"))
			p.Client = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/jpeg"}}, Body: io.NopCloser(strings.NewReader("jpeg"))}, nil
			})}
			mux := http.NewServeMux()
			p.Routes(mux)
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+id+"/0/0/0", nil))
			if w.Code != 200 || w.Body.String() != "jpeg" || w.Header().Get("Content-Type") != "image/jpeg" {
				t.Fatalf("%d %q %v", w.Code, w.Body, w.Header())
			}
		})
	}
}

func TestAltoAdigeMixedTiles(t *testing.T) {
	jpeg, png := "\xff\xd8\xff\xe0 inside the province", "\x89PNG\r\n\x1a\n over the border"
	for tile, want := range map[string][2]string{"14/8704/5801": {"image/jpeg", jpeg}, "14/8702/5815": {"image/png", png}} {
		p := New(t.TempDir())
		p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
			if r.URL.String() != "https://geoservices.buergernetz.bz.it/mapproxy/root/wmts/p_bz-Orthoimagery:Aerial-2023-RGB/EPSG_3857/"+tile+".png" {
				t.Fatalf("wrong tile: %s", r.URL)
			}
			return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {want[0]}}, Body: io.NopCloser(strings.NewReader(want[1]))}, nil
		})}
		mux := http.NewServeMux()
		p.Routes(mux)
		for _, cache := range []string{"miss", "hit"} {
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/it-alto-adige-imagery/"+tile, nil))
			if w.Code != 200 || w.Body.String() != want[1] || w.Header().Get("Content-Type") != want[0] || w.Header().Get("X-Cache") != cache {
				t.Fatalf("%s: %d %v", tile, w.Code, w.Header())
			}
		}
	}
}

func TestPiemonteJPEGURL(t *testing.T) {
	p := New(t.TempDir())
	calls := 0
	p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if got := r.URL.Query().Get("FORMAT"); got != "image/jpeg" {
			t.Fatalf("FORMAT=%s", got)
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/jpeg"}}, Body: io.NopCloser(strings.NewReader("jpeg"))}, nil
	})}
	mux := http.NewServeMux()
	p.Routes(mux)
	// Pages opened before the change still ask without the extension; both share one cached tile.
	for _, path := range []string{"15/17106/11837.jpg", "15/17106/11837"} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/it-piemonte-imagery/"+path, nil))
		if w.Code != 200 || w.Body.String() != "jpeg" || w.Header().Get("Content-Type") != "image/jpeg" {
			t.Fatalf("%s: %d %q %v", path, w.Code, w.Body, w.Header())
		}
	}
	if calls != 1 {
		t.Fatalf("%d upstream requests", calls)
	}
}

func TestNZImageryWithoutKeyIsWorldImagery(t *testing.T) {
	t.Setenv("LINZ_BASEMAPS_KEY", "")
	p := New(t.TempDir())
	calls := 0
	p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if got := r.URL.String(); got != "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/2565/4026" {
			t.Fatalf("wrong tile: %s", got)
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/jpeg"}}, Body: io.NopCloser(strings.NewReader("esri"))}, nil
	})}
	mux := http.NewServeMux()
	p.Routes(mux)
	for _, id := range []string{"nz-imagery", "world"} { // one shared cached tile
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+id+"/12/4026/2565", nil))
		if w.Code != 200 || w.Body.String() != "esri" || w.Header().Get("Content-Type") != "image/jpeg" {
			t.Fatalf("%s: %d %q %v", id, w.Code, w.Body, w.Header())
		}
	}
	if calls != 1 {
		t.Fatalf("%d upstream requests", calls)
	}
}

func TestNZImageryKeyStaysPrivate(t *testing.T) {
	const key = "c0secret+key"
	t.Setenv("LINZ_BASEMAPS_KEY", key)
	p := New(t.TempDir())
	p.Delays = nil
	var seen strings.Builder // everything logged or answered
	p.Logf = func(format string, args ...any) { fmt.Fprintf(&seen, format+"\n", args...) }
	mode := "ok"
	p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Host != "basemaps.linz.govt.nz" || !strings.HasPrefix(r.URL.Path, "/v1/tiles/aerial/WebMercatorQuad/12/4026/") || !strings.HasSuffix(r.URL.Path, ".webp") || r.URL.Query().Get("api") != key {
			t.Error("wrong LINZ request")
		}
		ctype := "image/webp"
		switch mode {
		case "network":
			return nil, errors.New("connection reset")
		case "type":
			ctype = "text/html"
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {ctype}}, Body: io.NopCloser(strings.NewReader("webp"))}, nil
	})}
	mux := http.NewServeMux()
	p.Routes(mux)
	for _, tc := range []struct {
		mode, y string
		code    int
	}{{"ok", "2565", 200}, {"network", "2566", 502}, {"type", "2567", 502}} {
		mode = tc.mode
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/nz-imagery/12/4026/"+tc.y, nil))
		if w.Code != tc.code || tc.code == 200 && w.Header().Get("Content-Type") != "image/webp" {
			t.Fatalf("%s: %d %v", tc.mode, w.Code, w.Header())
		}
		fmt.Fprintln(&seen, w.Body, w.Header())
	}
	files := 0
	if err := filepath.WalkDir(p.Dir, func(path string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			files++
		}
		fmt.Fprintln(&seen, path)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	if files != 1 || !strings.Contains(seen.String(), "connection reset") {
		t.Fatalf("%d cached files, seen %s", files, seen.String())
	}
	if strings.Contains(seen.String(), "secret") {
		t.Fatalf("key leaked: %s", seen.String())
	}
}

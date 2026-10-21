package ign

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestExternalMapsCache(t *testing.T) {
	for id, provider := range mapProviders {
		t.Run(id, func(t *testing.T) {
			p := New(t.TempDir())
			p.Delays = nil
			calls := 0
			fail := false
			p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				if r.URL.Scheme+"://"+r.URL.Host != provider.host {
					t.Fatalf("unexpected origin %s", r.URL)
				}
				if provider.layer != "" {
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
	for _, path := range []string{"unknown/0/0/0", "world/20/0/0", "world/1/2/0", "world/1/0/-1", "world/x/0/0", "cat-terrain/17/0/0", "cat-plan/10/0/0", "us-imagery/10/0/0"} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/"+path, nil))
		if w.Code != 404 {
			t.Fatalf("%s: %d", path, w.Code)
		}
	}
}

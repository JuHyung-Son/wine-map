package ign

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
)

func TestWorldImagery(t *testing.T) {
	// Esri World Imagery /tile/19/316654/433819 (Albany), HTTP 200.
	placeholder, err := os.ReadFile("testdata/world-placeholder.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if !worldPlaceholder(placeholder) || worldPlaceholder(make([]byte, len(placeholder))) {
		t.Fatal("expected an exact placeholder match")
	}
	// Only the upper right child should be white.
	img := image.NewGray(image.Rect(0, 0, 256, 256))
	for y := 0; y < 128; y++ {
		for x := 128; x < 256; x++ {
			img.SetGray(x, y, color.Gray{Y: 255})
		}
	}
	var photo bytes.Buffer
	if err := jpeg.Encode(&photo, img, nil); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name      string
		cached    bool
		photoZoom int
		calls     int
	}{
		{"original", false, 19, 1},
		{"missing", false, 18, 2},
		{"disk placeholder", true, 18, 1},
		{"gap", false, 16, 3},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := New(t.TempDir())
			if tc.cached {
				p.write("maps/world/19/433819/316654", placeholder)
			}
			calls := 0
			p.Client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				body := placeholder
				if r.URL.Path == mapProviders["world"].path+"/19/316654/433819" && tc.photoZoom == 19 ||
					r.URL.Path == mapProviders["world"].path+"/18/158327/216909" && tc.photoZoom == 18 {
					body = photo.Bytes()
				}
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/jpeg"}}, Body: io.NopCloser(bytes.NewReader(body))}, nil
			})
			mux := http.NewServeMux()
			p.Routes(mux)
			for i := 0; i < 2; i++ {
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/world/19/433819/316654", nil))
				if tc.photoZoom == 16 {
					if w.Code != 502 || w.Header().Get("Cache-Control") != "no-store" {
						t.Fatalf("gap: %d %v", w.Code, w.Header())
					}
					continue
				}
				if w.Code != 200 || (i == 1 && w.Header().Get("X-Cache") != "hit") {
					t.Fatalf("%d %v", w.Code, w.Header())
				}
				if tc.photoZoom == 19 {
					if !bytes.Equal(w.Body.Bytes(), photo.Bytes()) {
						t.Fatal("original changed")
					}
					continue
				}
				got, err := jpeg.Decode(w.Body)
				if err != nil || got.Bounds() != img.Bounds() {
					t.Fatalf("invalid overzoom: %v", err)
				}
				for _, pt := range []image.Point{{8, 8}, {247, 247}} {
					v, _, _, _ := got.At(pt.X, pt.Y).RGBA()
					if v < 60000 {
						t.Fatalf("wrong quadrant at %v", pt)
					}
				}
			}
			if calls != tc.calls {
				t.Fatalf("upstream requests: %d, want %d", calls, tc.calls)
			}
		})
	}
}

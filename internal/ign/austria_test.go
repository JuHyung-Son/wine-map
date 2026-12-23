package ign

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func austrianTile(t *testing.T, at func(x, y int) color.Color) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 256, 256))
	for y := range 256 {
		for x := range 256 {
			img.Set(x, y, at(x, y))
		}
	}
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, nil); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestAustriaOutsideIsNotPaintedWhite(t *testing.T) {
	green := color.RGBA{40, 90, 40, 255}
	inside := austrianTile(t, func(x, y int) color.Color {
		if x > 100 && x < 150 && y > 100 && y < 150 { // a bright roof
			return color.White
		}
		return green
	})
	border := austrianTile(t, func(x, y int) color.Color {
		if y >= 128 {
			return color.White
		}
		return green
	})
	outside := austrianTile(t, func(int, int) color.Color { return color.Gray{253} })

	for _, tc := range []struct {
		name  string
		tile  []byte
		code  int
		ctype string
	}{{"inside", inside, 200, "image/jpeg"}, {"border", border, 200, "image/png"}, {"outside", outside, 404, ""}} {
		t.Run(tc.name, func(t *testing.T) {
			p := New(t.TempDir())
			calls := 0
			p.Client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
				calls++
				if got := r.URL.String(); got != "https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/13/2834/4446.jpeg" {
					t.Fatal(got)
				}
				return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/jpeg"}}, Body: io.NopCloser(bytes.NewReader(tc.tile))}, nil
			})}
			mux := http.NewServeMux()
			p.Routes(mux)
			for range 2 { // the second answer comes from the cache
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, httptest.NewRequest("GET", "/ign/maps/at-imagery/13/4446/2834", nil))
				if w.Code != tc.code || tc.code == 200 && w.Header().Get("Content-Type") != tc.ctype {
					t.Fatalf("%d %v", w.Code, w.Header())
				}
				switch tc.name {
				case "inside":
					if !bytes.Equal(w.Body.Bytes(), tc.tile) {
						t.Fatal("a tile inside Austria changed")
					}
				case "border":
					img, err := png.Decode(w.Body)
					if err != nil {
						t.Fatal(err)
					}
					if _, _, _, a := img.At(10, 200).RGBA(); a != 0 {
						t.Fatal("the outside is still painted")
					}
					if _, _, _, a := img.At(10, 100).RGBA(); a != 0xffff {
						t.Fatal("the inside became transparent")
					}
				}
			}
			if calls != 1 {
				t.Fatalf("%d upstream requests", calls)
			}
		})
	}
}

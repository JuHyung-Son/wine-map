package server

import (
	"fmt"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
)

// TINITALY covers collected camera boxes, not all Italy. Complete local tiles
// use native 10 m data; other tiles retain the explicitly attributed context DEM.
func italyTerrainMount(dir string) func(*http.ServeMux) {
	return func(mux *http.ServeMux) {
		mux.HandleFunc("GET /tiles/italy-terrain/{z}/{x}/{y}", func(w http.ResponseWriter, r *http.Request) {
			z, ez := strconv.Atoi(r.PathValue("z"))
			x, ex := strconv.Atoi(r.PathValue("x"))
			y, ey := strconv.Atoi(r.PathValue("y"))
			if ez != nil || ex != nil || ey != nil || z < 5 || z > 14 || x < 0 || y < 0 || x >= 1<<z || y >= 1<<z {
				http.NotFound(w, r)
				return
			}
			n := float64(int(1) << z)
			lon := func(v int) float64 { return float64(v)/n*360 - 180 }
			lat := func(v int) float64 { return math.Atan(math.Sinh(math.Pi*(1-2*float64(v)/n))) * 180 / math.Pi }
			if lon(x+1) < 6.6 || lon(x) > 18.6 || lat(y) < 35.4 || lat(y+1) > 47.2 {
				http.NotFound(w, r)
				return
			}
			path := filepath.Join(dir, strconv.Itoa(z), strconv.Itoa(x), strconv.Itoa(y)+".png")
			if st, err := os.Stat(path); err == nil && !st.IsDir() {
				w.Header().Set("Cache-Control", "public, max-age=86400")
				w.Header().Set("X-Terrain-Source", "TINITALY-1.1-10m")
				http.ServeFile(w, r, path)
			} else if os.IsNotExist(err) {
				w.Header().Set("Cache-Control", "public, max-age=3600")
				w.Header().Set("X-Terrain-Source", "Mapzen-context")
				http.Redirect(w, r, fmt.Sprintf("/ign/maps/italy-terrain/%d/%d/%d", z, x, y), http.StatusTemporaryRedirect)
			} else {
				http.Error(w, "terrain unavailable", http.StatusInternalServerError)
			}
		})
	}
}

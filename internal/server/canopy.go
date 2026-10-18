package server

import (
	"net/http"
	"path/filepath"
	"regexp"
)

// Only the public index and processed grids are exposed, never batch status/raw data.
func canopyMount(dir string) func(*http.ServeMux) {
	valid := regexp.MustCompile(`^(index|[0-9]{4}-[0-9]{4})\.json$`)
	return func(mux *http.ServeMux) {
		mux.HandleFunc("GET /api/canopy/{file}", func(w http.ResponseWriter, r *http.Request) {
			file := r.PathValue("file")
			if !valid.MatchString(file) {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Cache-Control", "public, max-age=3600")
			http.ServeFile(w, r, filepath.Join(dir, file))
		})
	}
}

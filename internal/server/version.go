package server

import (
	"encoding/json"
	"net/http"
	"path/filepath"
)

// Set by the release build. Local builds are deliberately not release versions.
var Commit = "local"
var BuiltAt = ""

type Version struct {
	Commit      string `json:"commit"`
	BuiltAt     string `json:"built_at"`
	DataVersion string `json:"data_version"`
}

func (s *Server) handleVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(Version{Commit: Commit, BuiltAt: BuiltAt, DataVersion: s.dataVersion})
}

func dataVersion(dir string) string {
	resolved, err := filepath.EvalSymlinks(dir)
	if err != nil {
		return ""
	}
	return filepath.Base(resolved)
}

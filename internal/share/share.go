// Package share stores immutable, unlisted map snapshots outside release directories.
package share

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"io"
	"math"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf16"
)

var idPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{16}$`)

func ValidID(id string) bool { return idPattern.MatchString(id) }

type snapshot struct {
	Query string `json:"query"`
}
type Handler struct {
	dir   string
	mu    sync.Mutex
	day   string
	total int
	seen  map[string]int
}

func New(dir string) *Handler { return &Handler{dir: dir, seen: map[string]int{}} }
func (h *Handler) Routes(m *http.ServeMux) {
	m.HandleFunc("POST /api/shares", h.create)
	m.HandleFunc("GET /api/shares/{id}", h.read)
}
func headers(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Content-Type-Options", "nosniff")
}
func (h *Handler) allow(r *http.Request) bool {
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		parts := strings.Split(forwarded, ",")
		ip = strings.TrimSpace(parts[len(parts)-1])
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	day := time.Now().UTC().Format("2006-01-02")
	if day != h.day {
		h.day = day
		h.total = 0
		h.seen = map[string]int{}
	}
	if h.total >= 500 || h.seen[ip] >= 50 {
		return false
	}
	h.total++
	h.seen[ip]++
	return true
}
func validQuery(query string) bool {
	q, err := url.ParseQuery(strings.TrimPrefix(query, "?"))
	if err != nil || len(query) > 1200000 {
		return false
	}
	for key, values := range q {
		if len(values) != 1 {
			return false
		}
		switch key {
		case "scene", "view", "lang", "terrain", "kind", "id":
		default:
			return false
		}
	}
	if q.Get("lang") != "ko" && q.Get("lang") != "en" && q.Get("lang") != "ja" {
		return false
	}
	view := strings.Split(q.Get("view"), ",")
	if len(view) != 5 {
		return false
	}
	bounds := [][2]float64{{-180, 180}, {-85, 85}, {7, 18}, {-360, 360}, {0, 75}}
	for i, part := range view {
		value, err := strconv.ParseFloat(part, 64)
		if err != nil || math.IsNaN(value) || math.IsInf(value, 0) || value < bounds[i][0] || value > bounds[i][1] {
			return false
		}
	}
	var scene struct {
		V           int `json:"v"`
		Annotations []struct {
			ID       string    `json:"id"`
			Title    string    `json:"title"`
			Memo     string    `json:"memo"`
			Position []float64 `json:"position"`
		} `json:"annotations"`
	}
	if json.Unmarshal([]byte(q.Get("scene")), &scene) != nil || scene.V != 1 || len(scene.Annotations) > 50 {
		return false
	}
	ids := map[string]bool{}
	for _, pin := range scene.Annotations {
		if pin.ID == "" || len(pin.ID) > 80 || ids[pin.ID] || len(utf16.Encode([]rune(pin.Title))) > 80 || len(utf16.Encode([]rune(pin.Memo))) > 2000 || len(pin.Position) != 2 || math.Abs(pin.Position[0]) > 180 || math.Abs(pin.Position[1]) > 85 {
			return false
		}
		ids[pin.ID] = true
	}
	return true
}
func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	headers(w)
	if strings.Split(r.Header.Get("Content-Type"), ";")[0] != "application/json" {
		http.Error(w, "JSON required", http.StatusUnsupportedMediaType)
		return
	}
	var s snapshot
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1300000))
	dec.DisallowUnknownFields()
	if dec.Decode(&s) != nil || dec.Decode(new(any)) != io.EOF || !validQuery(s.Query) {
		http.Error(w, "Invalid snapshot", 400)
		return
	}
	if !h.allow(r) {
		http.Error(w, "Try again tomorrow", http.StatusTooManyRequests)
		return
	}
	if err := os.MkdirAll(h.dir, 0700); err != nil {
		http.Error(w, "Storage unavailable", http.StatusServiceUnavailable)
		return
	}
	raw := make([]byte, 12)
	if _, err := rand.Read(raw); err != nil {
		http.Error(w, "Storage unavailable", http.StatusServiceUnavailable)
		return
	}
	id := base64.RawURLEncoding.EncodeToString(raw)
	f, err := os.CreateTemp(h.dir, ".pending-")
	if err != nil {
		http.Error(w, "Storage unavailable", http.StatusServiceUnavailable)
		return
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(s)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Rename(f.Name(), filepath.Join(h.dir, id+".json"))
	}
	if err != nil {
		http.Error(w, "Storage unavailable", http.StatusServiceUnavailable)
		return
	}
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]string{"id": id})
}
func (h *Handler) read(w http.ResponseWriter, r *http.Request) {
	headers(w)
	id := r.PathValue("id")
	if !ValidID(id) {
		http.NotFound(w, r)
		return
	}
	data, err := os.ReadFile(filepath.Join(h.dir, id+".json"))
	if os.IsNotExist(err) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "Storage unavailable", http.StatusServiceUnavailable)
		return
	}
	_, _ = w.Write(data)
}

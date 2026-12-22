// Package contact receives messages from the site's contact form.
//
// A message is written as one JSON file into a spool directory; on the
// server a systemd timer moves the spool to S3 (contact/ prefix), which
// remains the record. When contact notification is enabled, a new object
// also emails the operator. The sender's IP is used only for the in-memory
// rate limit and is never stored.
//
// Package onboarding spools its mail through Spool. The form cannot produce
// those kinds: Kinds is the complete list of what it accepts.
package contact

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/mail"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// Limits of one message.
const (
	MaxMessage = 2000 // characters
	MaxReply   = 200
	maxBody    = 16 << 10
)

// Kinds of messages offered by the form.
// visit is a request to hear when a region's travel guide is ready. It is not a booking.
var Kinds = map[string]bool{"data": true, "suggest": true, "other": true, "visit": true}

// regionID is a map region id. It is not an email address or free text.
var regionID = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// Message is what gets stored.
type Message struct {
	Time    time.Time `json:"time"`
	Kind    string    `json:"kind"`
	Message string    `json:"message"`
	Reply   string    `json:"reply,omitempty"`
	Page    string    `json:"page,omitempty"`
	// Region is the map region id for a visit-guide request. Empty otherwise.
	Region string `json:"region,omitempty"`
}

// Handler accepts POST /api/contact.
type Handler struct {
	Dir string
	// PerIP messages per window from one address, Daily messages per day in total.
	PerIP  int
	Window time.Duration
	Daily  int
	Now    func() time.Time

	mu    sync.Mutex
	seen  map[string][]time.Time
	day   string
	count int
}

// New spools into dir with the default limits (5 per hour per address, 200 a day).
func New(dir string) *Handler {
	return &Handler{Dir: dir, PerIP: 5, Window: time.Hour, Daily: 200, Now: time.Now, seen: map[string][]time.Time{}}
}

// Routes registers the endpoint.
func (h *Handler) Routes(mux *http.ServeMux) { mux.Handle("POST /api/contact", h) }

type request struct {
	Kind    string `json:"kind"`
	Message string `json:"message"`
	Reply   string `json:"reply"`
	Page    string `json:"page"`
	Region  string `json:"region"`
	// Website is a hidden field; people never fill it, form bots do.
	Website string `json:"website"`
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		fail(w, http.StatusUnsupportedMediaType, "JSON으로 보내 주세요.")
		return
	}
	var req request
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil || dec.More() {
		fail(w, http.StatusBadRequest, "요청 형식이 올바르지 않습니다.")
		return
	}
	if req.Website != "" {
		// pretend success so the bot learns nothing
		w.WriteHeader(http.StatusNoContent)
		return
	}
	m, msg := validate(req)
	if msg != "" {
		fail(w, http.StatusBadRequest, msg)
		return
	}
	now := h.Now().UTC()
	if !h.allow(clientIP(r), now) {
		fail(w, http.StatusTooManyRequests, "잠시 후 다시 보내 주세요.")
		return
	}
	m.Time = now
	if err := Spool(h.Dir, m.Time, m); err != nil {
		fail(w, http.StatusInternalServerError, "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func validate(req request) (Message, string) {
	text := strings.TrimSpace(req.Message)
	reply := strings.TrimSpace(req.Reply)
	switch {
	case !Kinds[req.Kind]:
		return Message{}, "문의 종류를 골라 주세요."
	case text == "":
		return Message{}, "내용을 적어 주세요."
	case !utf8.ValidString(text) || utf8.RuneCountInString(text) > MaxMessage:
		return Message{}, "내용은 2,000자까지 쓸 수 있습니다."
	case len(reply) > MaxReply:
		return Message{}, "이메일 주소가 너무 깁니다."
	}
	if reply != "" {
		if a, err := mail.ParseAddress(reply); err != nil || a.Address != reply {
			return Message{}, "이메일 주소 형식이 올바르지 않습니다."
		}
	}
	page := req.Page
	if len(page) > 300 || !strings.HasPrefix(page, "/") {
		page = ""
	}
	region, regionMsg := cleanRegion(req.Region)
	if regionMsg != "" {
		return Message{}, regionMsg
	}
	return Message{Kind: req.Kind, Message: text, Reply: reply, Page: page, Region: region}, ""
}

func cleanRegion(raw string) (string, string) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", ""
	}
	if utf8.RuneCountInString(s) > 40 || !regionID.MatchString(s) {
		return "", "산지 표기가 올바르지 않습니다."
	}
	return s, ""
}

// allow applies the per-address and daily limits.
func (h *Handler) allow(ip string, now time.Time) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if d := now.Format("2006-01-02"); d != h.day {
		h.day, h.count = d, 0
		h.seen = map[string][]time.Time{} // also bounds the map
	}
	if h.count >= h.Daily {
		return false
	}
	recent := h.seen[ip][:0]
	for _, t := range h.seen[ip] {
		if now.Sub(t) < h.Window {
			recent = append(recent, t)
		}
	}
	if len(recent) >= h.PerIP {
		h.seen[ip] = recent
		return false
	}
	h.seen[ip] = append(recent, now)
	h.count++
	return true
}

// Spool stores v as one JSON file in dir, named after its time. The write is
// atomic: the spool mover never sees a half file.
func Spool(dir string, at time.Time, v any) error {
	if dir == "" {
		return errors.New("no contact directory")
	}
	b, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	var id [6]byte
	if _, err := rand.Read(id[:]); err != nil {
		return err
	}
	name := at.UTC().Format("20060102T150405Z") + "-" + hex.EncodeToString(id[:]) + ".json"
	if err := os.MkdirAll(filepath.Join(dir, ".tmp"), 0o750); err != nil {
		return err
	}
	tmp := filepath.Join(dir, ".tmp", name)
	if err := os.WriteFile(tmp, b, 0o640); err != nil {
		return err
	}
	return os.Rename(tmp, filepath.Join(dir, name))
}

// clientIP is the viewer address: CloudFront appends it last to
// X-Forwarded-For (only CloudFront can reach the server); locally RemoteAddr.
func clientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if ip := strings.TrimSpace(parts[len(parts)-1]); ip != "" {
			return ip
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func fail(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

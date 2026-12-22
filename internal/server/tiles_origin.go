package server

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

// tilesOriginPath is the optional prefix of the tile Worker
// (deploy/cloudflare-tiles): /current for the latest data, or an immutable data
// version such as /v/20261222-0900.
var tilesOriginPath = regexp.MustCompile(`^(/current|/v/[A-Za-z0-9._-]{1,64})$`)

// url.Parse lets characters such as quotes through in a host.
var tilesOriginHost = regexp.MustCompile(`^[A-Za-z0-9.-]+(:[0-9]+)?$`)

// NormalizeTilesOrigin validates the base URL of the static tile host:
// http(s)://host[:port], optionally followed by /current or /v/<data version>. Empty
// stays empty and means the tiles come from this server.
func NormalizeTilesOrigin(origin string) (string, error) {
	origin = strings.TrimSpace(origin)
	if origin == "" {
		return "", nil
	}
	u, err := url.Parse(origin)
	if err != nil {
		return "", fmt.Errorf("tiles origin: %w", err)
	}
	path := strings.TrimRight(u.Path, "/")
	if (u.Scheme != "http" && u.Scheme != "https") || !tilesOriginHost.MatchString(u.Host) || u.User != nil ||
		u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || (path != "" && !tilesOriginPath.MatchString(path)) {
		return "", fmt.Errorf("tiles origin %q: want http(s)://host[/current|/v/<version>]", u.Redacted())
	}
	return u.Scheme + "://" + strings.ToLower(u.Host) + path, nil
}

// WithTilesOrigin tells the web app to load the static map tiles from
// another host by adding <meta name="winemap-tiles-origin"> to every HTML
// page. An empty or invalid origin returns next unchanged.
func WithTilesOrigin(origin string, next http.Handler) http.Handler {
	origin, err := NormalizeTilesOrigin(origin)
	if err != nil || origin == "" {
		return next
	}
	meta := []byte(`<meta name="winemap-tiles-origin" content="` + html.EscapeString(origin) + `">`)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// A page stored before the origin was set must not be confirmed by its file date.
		if strings.Contains(r.Header.Get("Accept"), "text/html") && r.Header.Get("If-Modified-Since") != "" {
			r = r.Clone(r.Context())
			r.Header.Del("If-Modified-Since")
		}
		hw := &htmlMetaWriter{ResponseWriter: w, request: r, meta: meta}
		next.ServeHTTP(hw, r)
		hw.finish()
	})
}

// htmlMetaWriter holds back complete HTML responses to add a meta tag and
// passes everything else (assets, tiles, API, partial and 304 answers) through.
type htmlMetaWriter struct {
	http.ResponseWriter
	request *http.Request
	meta    []byte
	started bool
	html    bool
	body    bytes.Buffer
}

// Unwrap keeps http.ResponseController working.
func (w *htmlMetaWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *htmlMetaWriter) WriteHeader(status int) {
	if w.started {
		return
	}
	if status >= 200 {
		w.started = true
	}
	w.html = status == http.StatusOK && strings.HasPrefix(w.Header().Get("Content-Type"), "text/html")
	if !w.html {
		w.ResponseWriter.WriteHeader(status)
	}
}

func (w *htmlMetaWriter) Write(b []byte) (int, error) {
	if !w.started {
		if w.Header().Get("Content-Type") == "" {
			w.Header().Set("Content-Type", http.DetectContentType(b))
		}
		w.WriteHeader(http.StatusOK)
	}
	if w.html {
		return w.body.Write(b)
	}
	return w.ResponseWriter.Write(b)
}

func (w *htmlMetaWriter) finish() {
	if !w.html {
		return
	}
	h := w.Header()
	// The file date no longer identifies the page: changing or removing the
	// origin changes it too. The ETag below covers the injected tag.
	h.Del("Last-Modified")
	h.Del("Accept-Ranges")
	h.Del("Content-Length")
	h.Del("ETag")
	if w.request.Method == http.MethodHead {
		w.ResponseWriter.WriteHeader(http.StatusOK)
		return
	}
	body := w.body.Bytes()
	compressed := h.Get("Content-Encoding") == "gzip"
	if compressed {
		page, err := gunzip(body)
		if err != nil {
			http.Error(w.ResponseWriter, "page encoding", http.StatusInternalServerError)
			return
		}
		body = page
	}
	if i := bytes.Index(body, []byte("</head>")); i >= 0 {
		body = bytes.Join([][]byte{body[:i], w.meta, body[i:]}, nil)
	}
	sum := sha256.Sum256(body)
	etag := `"` + hex.EncodeToString(sum[:8]) + `"`
	if compressed {
		// CloudFront stores one variant per encoding; a weak tag names the page, not the bytes.
		body = gz(body)
	}
	// A page that must not be stored has no copy to confirm.
	if h.Get("Cache-Control") != "no-store" {
		h.Set("ETag", "W/"+etag)
		for tag := range strings.SplitSeq(w.request.Header.Get("If-None-Match"), ",") {
			if strings.TrimPrefix(strings.TrimSpace(tag), "W/") == etag {
				h.Del("Content-Type")
				h.Del("Content-Encoding")
				w.ResponseWriter.WriteHeader(http.StatusNotModified)
				return
			}
		}
	}
	h.Set("Content-Length", strconv.Itoa(len(body)))
	w.ResponseWriter.WriteHeader(http.StatusOK)
	w.ResponseWriter.Write(body)
}

func gunzip(b []byte) ([]byte, error) {
	zr, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	defer zr.Close()
	return io.ReadAll(zr)
}

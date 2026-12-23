// Package cyclone serves tropical cyclone tracks by season, at GET /api/cyclones.
//
// The data is NOAA's IBTrACS v04r01, which is free public data. The history
// since 1980 is bundled; the current and the previous season come from a small
// file that NOAA updates about three times a week, downloaded on demand.
package cyclone

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	recentURL = "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.last3years.list.v04r01.csv"

	firstSeason = 1980

	refreshEvery    = 12 * time.Hour
	retryAfter      = 10 * time.Minute
	downloadTimeout = 90 * time.Second
	downloadWait    = 6 * time.Second
	maxDownload     = 64 << 20 // the file has about 12 MB
)

// Service answers cyclone requests. The zero value is not usable; use New.
type Service struct {
	Client *http.Client
	Now    func() time.Time
	Logf   func(format string, args ...any)

	wait    time.Duration // how long a request waits for a download
	history dataset

	mu      sync.Mutex
	recent  dataset       // the last good download, at first the history
	etag    string        // of recent; empty until a download succeeded
	current bool          // the last download attempt succeeded
	next    time.Time     // no download starts before
	running chan struct{} // closed when the running download ends; nil when none runs
}

// New returns a service holding the bundled history.
func New() *Service {
	history, err := loadBundle()
	if err != nil {
		panic("cyclone: bundled tracks: " + err.Error())
	}
	return &Service{
		Client:  &http.Client{Timeout: downloadTimeout},
		Now:     time.Now,
		Logf:    log.Printf,
		wait:    downloadWait,
		history: history,
		recent:  history,
	}
}

// Routes registers the service on mux.
func (s *Service) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/cyclones", s.handle)
}

func (s *Service) handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	year := s.Now().UTC().Year()
	season, err := strconv.Atoi(r.URL.Query().Get("season"))
	if err != nil || season < firstSeason || season > year+1 {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusBadRequest)
		io.WriteString(w, "{\"error\":\"invalid_request\"}\n")
		return
	}
	data, maxAge := s.history, 24*time.Hour
	if season >= year-1 {
		data, maxAge = s.latest(r.Context())
	}
	body, err := json.Marshal(struct {
		Season  int     `json:"season"`
		Updated string  `json:"updated"`
		Through int64   `json:"through"`
		Storms  []Storm `json:"storms"`
	}{season, data.updated, data.through, data.during(season)})
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(int(maxAge.Seconds())))
	w.Header().Set("Vary", "Accept-Encoding")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		zw := gzip.NewWriter(w)
		zw.Write(body)
		zw.Close()
		return
	}
	w.Write(body)
}

// latest returns the newest data for the recent seasons and how long an answer
// from it may be cached. It starts a download when one is due and waits a
// moment for it, then settles for what there is.
func (s *Service) latest(ctx context.Context) (dataset, time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.running == nil && !s.Now().Before(s.next) {
		s.running = make(chan struct{})
		// Not tied to this request: it takes longer than a visitor waits.
		go s.refresh(s.running, s.etag)
	}
	if done := s.running; done != nil {
		s.mu.Unlock()
		timeout := time.NewTimer(s.wait)
		select {
		case <-done:
		case <-timeout.C:
		case <-ctx.Done():
		}
		timeout.Stop()
		s.mu.Lock()
	}
	if s.running != nil || !s.current {
		return s.recent, time.Minute
	}
	return s.recent, time.Hour
}

// refresh downloads the recent file unless it still has etag, then closes done.
func (s *Service) refresh(done chan struct{}, etag string) {
	data, newETag, err := s.download(etag)
	if err != nil {
		s.Logf("cyclone: %v", err)
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	s.current = err == nil
	s.next = s.Now().Add(refreshEvery)
	switch {
	case err != nil:
		s.next = s.Now().Add(retryAfter)
	case data != nil:
		s.recent, s.etag = *data, newETag
	}
	s.running = nil
	close(done)
}

// download returns nil data when the file still has etag.
func (s *Service) download(etag string) (data *dataset, newETag string, err error) {
	req, err := http.NewRequest(http.MethodGet, recentURL, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "cyclone-tracks/1.0")
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	resp, err := s.Client.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err // the URL is long and constant
		}
		return nil, "", fmt.Errorf("request: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotModified && etag != "" {
		return nil, "", nil
	}
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("NOAA answered %d", resp.StatusCode)
	}
	modified, err := http.ParseTime(resp.Header.Get("Last-Modified"))
	if err != nil {
		return nil, "", fmt.Errorf("Last-Modified: %w", err)
	}
	seasons, err := parse(http.MaxBytesReader(nil, resp.Body, maxDownload))
	if err != nil {
		return nil, "", fmt.Errorf("file: %w", err)
	}
	d := newDataset(modified.UTC().Format(time.DateOnly), seasons)
	return &d, resp.Header.Get("ETag"), nil
}

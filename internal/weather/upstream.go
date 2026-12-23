package weather

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"golang.org/x/time/rate"
)

const (
	userAgent = "WineGIS/1.0 (https://winegis.com; support@winegis.com)" // MET Norway requires a contact

	maxBody  = 1 << 20
	inFlight = 8
	// pause is how long an upstream that refused a call is left alone.
	pause = time.Minute

	// Waiting for a turn and then for the answer must end before cmd/server
	// drops the visitor's request after 30 s.
	placePatience   = 15 * time.Second
	latticePatience = 12 * time.Second
	upstreamTimeout = 12 * time.Second
)

// upstream paces the calls to one service.
type upstream struct {
	limiter *rate.Limiter
	slots   chan struct{} // holds one element per call in flight
	resume  time.Time     // no calls before; guarded by Proxy.mu
}

func newUpstream(perSecond rate.Limit, burst int) *upstream {
	return &upstream{limiter: rate.NewLimiter(perSecond, burst), slots: make(chan struct{}, inFlight)}
}

// acquire waits for a turn, which release ends. A wait that would take longer
// than patience fails at once where that is known.
func (u *upstream) acquire(patience time.Duration) (release func(), err error) {
	ctx, cancel := context.WithTimeout(context.Background(), patience)
	defer cancel()
	if u.limiter.Wait(ctx) != nil {
		return nil, errBusy
	}
	select {
	case u.slots <- struct{}{}:
		return func() { <-u.slots }, nil
	case <-ctx.Done():
		return nil, errBusy
	}
}

func (p *Proxy) paused(u *upstream) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.Now().Before(u.resume)
}

// fetch asks upstream for k; old is the expired series, if any. The errors are
// safe to log: they hold neither the URL, which has a position, nor the body.
func (p *Proxy) fetch(k key, old *series, patience time.Duration) (*series, error) {
	from := k.kind.source()
	u := p.upstreams[from]
	release, err := u.acquire(patience)
	if err != nil {
		return nil, err
	}
	defer release()
	if p.paused(u) {
		return nil, errBusy
	}

	req, err := http.NewRequest(http.MethodGet, k.kind.url(k, p.Now()), nil)
	if err != nil {
		return nil, fmt.Errorf("%s request is malformed", from)
	}
	req.Header.Set("User-Agent", userAgent)
	if old != nil && old.lastModified != "" {
		req.Header.Set("If-Modified-Since", old.lastModified)
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err // drops the URL
		}
		return nil, fmt.Errorf("%s request: %w", from, err)
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusNonAuthoritativeInfo:
		p.Logf("weather: %s answered 203: this version of its API is deprecated", from)
	case http.StatusNotModified:
		if old == nil {
			return nil, fmt.Errorf("%s answered 304 without being asked", from)
		}
		same := *old
		same.expires = k.kind.expires(k, resp.Header, p.Now())
		return &same, nil
	case http.StatusTooManyRequests, http.StatusForbidden:
		p.mu.Lock()
		u.resume = p.Now().Add(pause)
		p.mu.Unlock()
		return nil, fmt.Errorf("%s answered %d: %w", from, resp.StatusCode, errBusy)
	default:
		return nil, fmt.Errorf("%s answered %d", from, resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, fmt.Errorf("%s body: %w", from, err)
	}
	if len(body) > maxBody {
		return nil, fmt.Errorf("%s body is too large", from)
	}
	s, ok := k.kind.parse(k, resp.Header, body)
	if !ok {
		return nil, fmt.Errorf("%s body is malformed", from)
	}
	s.expires = k.kind.expires(k, resp.Header, p.Now())
	return s, nil
}

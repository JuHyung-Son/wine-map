package weather

import (
	"context"
	"errors"
	"net/http"
	"time"
)

const (
	staleTTL   = time.Minute // wait before retrying a refresh that failed
	maxEntries = 1024
)

type key struct {
	kind     kind
	lat, lon int       // thousandths of a degree
	start    time.Time // of the calendar month or year; zero for a forecast
}

// kind is a sort of series: how to ask for it, to read it and to keep it.
type kind interface {
	source() source
	url(k key, now time.Time) string
	parse(k key, h http.Header, body []byte) (*series, bool)
	expires(k key, h http.Header, now time.Time) time.Time
}

type entry struct {
	series *series
	used   uint64 // larger is later
}

// call is an upstream request that concurrent requests for its key wait for.
// res and err are set before done is closed.
type call struct {
	done chan struct{}
	res  *series
	err  error
}

var closed = func() chan struct{} {
	c := make(chan struct{})
	close(c)
	return c
}()

// load returns the series of keys, in their order.
func (p *Proxy) load(ctx context.Context, keys []key, patience time.Duration) ([]*series, error) {
	calls := make([]*call, len(keys))
	p.mu.Lock()
	for i, k := range keys {
		calls[i] = p.join(k, patience)
	}
	p.mu.Unlock()
	all := make([]*series, len(keys))
	for i, c := range calls {
		select {
		case <-c.done:
		case <-ctx.Done():
			return nil, ctx.Err()
		}
		if c.err != nil {
			return nil, c.err
		}
		all[i] = c.res
	}
	return all, nil
}

// join returns the cached series, or the one upstream call that refreshes it.
// It runs with p.mu held.
func (p *Proxy) join(k key, patience time.Duration) *call {
	var old *series
	if e, ok := p.cache[k]; ok {
		p.uses++
		e.used = p.uses
		if p.Now().Before(e.series.expires) {
			return &call{done: closed, res: e.series}
		}
		old = e.series
	}
	c, ok := p.calls[k]
	if !ok {
		c = &call{done: make(chan struct{})}
		p.calls[k] = c
		// Not tied to a visitor's request: others may join, and the series is cached.
		go p.refresh(k, c, old, patience)
	}
	return c
}

// refresh fetches k into the cache and completes c. After a failure an expired
// series is kept in use for staleTTL.
func (p *Proxy) refresh(k key, c *call, old *series, patience time.Duration) {
	res, err := p.fetch(k, old, patience)
	if err != nil && err != errBusy {
		p.Logf("weather: %v", err)
	}
	if err != nil && old != nil {
		stale := *old
		stale.expires = p.Now().Add(staleTTL)
		res, err = &stale, nil
	}

	p.mu.Lock()
	defer p.mu.Unlock()
	if c.res, c.err = res, err; err == nil {
		p.store(k, res)
	}
	delete(p.calls, k)
	close(c.done)
}

var errBusy = errors.New("too many upstream calls")

// store runs with p.mu held.
func (p *Proxy) store(k key, s *series) {
	if _, ok := p.cache[k]; !ok && len(p.cache) >= maxEntries {
		var oldest key
		used := p.uses + 1
		for k, e := range p.cache {
			if e.used < used {
				oldest, used = k, e.used
			}
		}
		delete(p.cache, oldest)
	}
	p.uses++
	p.cache[k] = &entry{series: s, used: p.uses}
}

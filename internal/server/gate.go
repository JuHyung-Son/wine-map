package server

import (
	"net/http"
	"sync/atomic"
	"time"
)

// Gate parks requests until startup completes.
type Gate struct {
	handler atomic.Pointer[http.Handler]
	ready   chan struct{}
	timeout time.Duration
}

func NewGate() *Gate {
	// Leave room for the 503 before CloudFront's 30s origin timeout.
	return &Gate{ready: make(chan struct{}), timeout: 25 * time.Second}
}

// Set publishes the fully loaded handler exactly once.
func (g *Gate) Set(h http.Handler) {
	g.handler.Store(&h)
	close(g.ready)
}

func (g *Gate) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if h := g.handler.Load(); h != nil {
		(*h).ServeHTTP(w, r)
		return
	}

	timer := time.NewTimer(g.timeout)
	defer timer.Stop()
	select {
	case <-r.Context().Done():
		return
	case <-timer.C:
		setFrameHeaders(w.Header(), nil)
		w.Header().Set("Retry-After", "2")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusServiceUnavailable)
	case <-g.ready:
		// Parking consumed part of the server's write timeout.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(30 * time.Second))
		(*g.handler.Load()).ServeHTTP(w, r)
	}
}

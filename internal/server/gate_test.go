package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/synctest"
	"time"
)

type deadlineRecorder struct {
	*httptest.ResponseRecorder
	deadline time.Time
}

func (w *deadlineRecorder) SetWriteDeadline(d time.Time) error {
	w.deadline = d
	return nil
}

func TestGateReleaseAndFastPath(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		g := NewGate()
		var parked [32]*deadlineRecorder
		for i := range parked {
			w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder()}
			parked[i] = w
			go g.ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
		}
		synctest.Wait()
		time.Sleep(24 * time.Second)
		for _, w := range parked {
			if w.Code != 200 || w.Body.Len() != 0 {
				t.Fatal("response before readiness")
			}
		}
		g.Set(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}))
		synctest.Wait()
		for _, w := range parked {
			if w.Code != 204 || !w.deadline.Equal(time.Now().Add(30*time.Second)) {
				t.Fatalf("parked response: status %d, deadline %v", w.Code, w.deadline)
			}
		}
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder()}
		g.ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
		if w.Code != 204 || !w.deadline.IsZero() {
			t.Fatalf("ready response: status %d, deadline %v", w.Code, w.deadline)
		}
	})
}

func TestGateTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		g := NewGate()
		g.timeout = 50 * time.Millisecond
		w := httptest.NewRecorder()
		start := time.Now()
		g.ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
		checkFrameHeaders(t, w.Result().Header, "frame-ancestors 'self'", "SAMEORIGIN")
		if time.Since(start) != g.timeout || w.Code != 503 || w.Header().Get("Retry-After") != "2" || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("after %v: status %d, headers %v", time.Since(start), w.Code, w.Header())
		}
	})
}

func TestGateCancellation(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		g := NewGate()
		ctx, cancel := context.WithCancel(t.Context())
		w := httptest.NewRecorder()
		w.Code = 0
		done := make(chan struct{})
		go func() {
			g.ServeHTTP(w, httptest.NewRequestWithContext(ctx, "GET", "/", nil))
			close(done)
		}()
		synctest.Wait()
		cancel()
		synctest.Wait()
		select {
		case <-done:
			if w.Code != 0 || w.Body.Len() != 0 || len(w.Header()) != 0 {
				t.Fatal("wrote a response after cancellation")
			}
		default:
			t.Fatal("still parked after cancellation")
		}
	})
}

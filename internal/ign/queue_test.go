package ign

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
	"testing/synctest"
	"time"
)

func queueProxy(calls *int, block <-chan struct{}) *Proxy {
	p := New("")
	p.Client = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		*calls++
		if block != nil {
			<-block
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"image/png"}}, Body: io.NopCloser(strings.NewReader("tile"))}, nil
	})}
	return p
}

var queued = resource{key: "k", upstream: "/k", ctype: "image/png"}

func TestUpstreamPool(t *testing.T) {
	p := New("")
	tr := p.Client.Transport.(*http.Transport)
	if cap(p.sem) != 32 || tr.MaxIdleConnsPerHost != 32 || tr.MaxConnsPerHost != 32 || tr.Proxy == nil {
		t.Fatalf("sem %d, idle %d, conns %d", cap(p.sem), tr.MaxIdleConnsPerHost, tr.MaxConnsPerHost)
	}
}

func TestQueuedRequestIsDroppedOnlyWhenEveryCallerLeft(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		p := queueProxy(&calls, nil)
		for range cap(p.sem) {
			p.sem <- struct{}{}
		}
		first, leaveFirst := context.WithCancel(t.Context())
		second, leaveSecond := context.WithCancel(t.Context())
		results := make(chan result, 3)
		go func() { results <- p.fetch(first, queued) }()
		synctest.Wait()
		go func() { results <- p.fetch(second, queued) }()
		synctest.Wait()

		leaveFirst()
		synctest.Wait()
		if len(p.calls) != 1 || len(results) != 0 {
			t.Fatal("dropped a tile the second caller still wants")
		}
		leaveSecond()
		synctest.Wait()
		for range 2 {
			if r := <-results; !errors.Is(r.err, context.Canceled) {
				t.Fatalf("result = %+v", r)
			}
		}
		if len(p.calls) != 0 || calls != 0 || len(p.sem) != cap(p.sem) {
			t.Fatalf("calls %d, upstream %d, slots %d", len(p.calls), calls, len(p.sem))
		}

		for range cap(p.sem) {
			<-p.sem
		}
		if r := p.fetch(t.Context(), queued); r.status != 200 || calls != 1 || len(p.sem) != 0 {
			t.Fatalf("result %+v, upstream %d, slots %d", r, calls, len(p.sem))
		}
	})
}

func TestCallerJoiningAbandonedCallGetsTile(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		p := queueProxy(&calls, nil)
		abandoned := &call{done: make(chan struct{}), cancel: func() {}}
		p.calls[queued.key] = abandoned
		got := make(chan result, 1)
		go func() { got <- p.fetch(t.Context(), queued) }()
		synctest.Wait()
		abandoned.res = result{err: context.Canceled}
		p.mu.Lock()
		delete(p.calls, queued.key)
		p.mu.Unlock()
		close(abandoned.done)
		if r := <-got; r.status != 200 || calls != 1 {
			t.Fatalf("result %+v, upstream %d", r, calls)
		}
	})
}

func TestSentRequestFinishesAfterCallerLeaves(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		calls := 0
		block := make(chan struct{})
		p := queueProxy(&calls, block)
		ctx, leave := context.WithCancel(t.Context())
		got := make(chan result, 1)
		go func() { got <- p.fetch(ctx, queued) }()
		synctest.Wait()
		leave()
		time.Sleep(time.Second)
		close(block)
		if r := <-got; r.status != 200 || calls != 1 || len(p.sem) != 0 {
			t.Fatalf("result %+v, upstream %d, slots %d", r, calls, len(p.sem))
		}
	})
}

// Command server serves the Burgundy climat map: the built web app, the
// climat API and the vector/terrain tiles.
//
//	server -data .data/build -web web/dist -addr 127.0.0.1:8090
package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"winemap/internal/billing"
	"winemap/internal/contact"
	"winemap/internal/cyclone"
	"winemap/internal/ign"
	"winemap/internal/onboarding"
	"winemap/internal/server"
	"winemap/internal/share"
	"winemap/internal/weather"
)

func main() {
	data := flag.String("data", ".data/build", "pipeline output directory")
	web := flag.String("web", "web/dist", "built web app directory (empty: API only)")
	addr := flag.String("addr", "127.0.0.1:8090", "listen address")
	ignCache := flag.String("ign-cache", ".data/cache/ign", "IGN tile cache directory (empty: relay without disk cache)")
	ignUpstream := flag.String("ign-upstream", ign.Upstream, "IGN Géoplateforme base URL")
	contentDir := flag.String("content", "content", "hand-maintained content directory (producers.json, owners.json)")
	contactDir := flag.String("contact-dir", ".data/contact", "spool directory of contact-form messages and onboarding mail (moved to S3 on the server)")
	shareDir := flag.String("share-dir", ".data/shares", "persistent immutable map snapshots")
	flag.Parse()
	// Optional host of the static map tiles (deploy/cloudflare-tiles); empty: this server.
	tilesOrigin, err := server.NormalizeTilesOrigin(os.Getenv("WINEMAP_TILES_ORIGIN"))
	if err != nil {
		log.Printf("ignoring WINEMAP_TILES_ORIGIN, tiles stay on this server: %v", err)
	}
	paddle, err := billing.ParseConfig(os.Getenv)
	if err != nil {
		log.Printf("Paddle checkout disabled: %v", err)
	}
	meteo, err := weather.ParseConfig(os.Getenv)
	if err != nil {
		log.Printf("weather disabled: %v", err)
	}

	started := time.Now()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	ln, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	gate := server.NewGate()
	srv := &http.Server{
		Addr:              *addr,
		Handler:           gate,
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	go func() {
		log.Printf("listening on http://%s", ln.Addr())
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	loaded := make(chan *server.Server)
	go func() {
		s, err := server.Open(*data, *web)
		if err != nil {
			log.Fatal(err)
		}

		if err := s.LoadContent(*contentDir); err != nil {
			log.Fatal(err)
		}
		relay := ign.New(*ignCache)
		relay.Upstream = *ignUpstream
		s.Mount(relay.Routes)
		s.Mount(contact.New(*contactDir).Routes)
		s.Mount(share.New(*shareDir).Routes)
		s.Mount(weather.New(meteo).Routes)
		s.Mount(cyclone.New().Routes)
		payments := billing.New(paddle)
		customers := onboarding.New(payments, paddle.DataDir, *contactDir)
		payments.OnSubscription = customers.NotifySubscription
		s.Mount(payments.Routes)
		s.Mount(customers.Routes)
		s.ServeCustomers(customers.Page)
		loaded <- s
	}()
	select {
	case s := <-loaded:
		defer s.Close()
		gate.Set(server.WithTilesOrigin(tilesOrigin, s.Handler()))
		log.Printf("ready after %s", time.Since(started))
		<-stop
	case <-stop:
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

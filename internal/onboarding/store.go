package onboarding

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"winemap/internal/billing"
)

// store keeps one file per tenant. Reads take no lock: files are replaced whole.
type store struct {
	dir string
	mu  sync.Mutex // serializes create and update
}

func (s *store) path(slug string) string { return filepath.Join(s.dir, slug+".json") }

// load returns fs.ErrNotExist for a slug without a tenant.
func (s *store) load(slug string) (Tenant, error) {
	if !validSlug(slug) {
		return Tenant{}, fs.ErrNotExist
	}
	b, err := os.ReadFile(s.path(slug))
	if err != nil {
		return Tenant{}, err
	}
	var t Tenant
	if err := json.Unmarshal(b, &t); err != nil {
		return Tenant{}, fmt.Errorf("tenant %s: %w", slug, err)
	}
	switch t.Status {
	case Template, Custom, Inactive:
	default:
		return Tenant{}, fmt.Errorf("tenant %s: status is not template, custom or inactive", slug)
	}
	t.Slug = slug
	// The operator edits this file, and the hosts go into a header.
	t.Domains, _ = hostnames(t.Domains)
	return t, nil
}

// find returns the first tenant that matches, or nil. A file broken by hand is
// skipped, so that it cannot stop every other customer.
func (s *store) find(match func(Tenant) bool) (*Tenant, error) {
	files, err := os.ReadDir(s.dir)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return nil, err
	}
	for _, file := range files {
		slug, ok := strings.CutSuffix(file.Name(), ".json")
		if !ok || !validSlug(slug) {
			continue
		}
		t, err := s.load(slug)
		if err != nil {
			log.Printf("onboarding: skipping: %v", err)
			continue
		}
		if match(t) {
			return &t, nil
		}
	}
	return nil, nil
}

// byToken returns nil when no tenant has the token.
func (s *store) byToken(token string) (*Tenant, error) {
	if len(token) != tokenLength {
		return nil, nil
	}
	return s.find(func(t Tenant) bool {
		return subtle.ConstantTimeCompare([]byte(t.ManageToken), []byte(token)) == 1
	})
}

// byPayment finds the page a payment already belongs to. A renewal is a new
// transaction of the same subscription.
func (s *store) byPayment(transactionID, subscriptionID string) (*Tenant, error) {
	return s.find(func(t Tenant) bool {
		return t.TransactionID == transactionID || t.SubscriptionID == subscriptionID
	})
}

// create stores a new tenant unless its payment or its slug is already used.
func (s *store) create(t Tenant) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	owned, err := s.byPayment(t.TransactionID, t.SubscriptionID)
	if err != nil {
		return err
	}
	if owned != nil {
		return exists(owned.Slug)
	}
	if _, err := os.Stat(s.path(t.Slug)); err == nil {
		return invalid(http.StatusConflict, map[string]string{"slug": "taken"})
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	return billing.WriteJSON(s.path(t.Slug), t)
}

// update applies change to the tenant that has token and returns both states,
// or nil when there is none. Nothing is written when change changes nothing.
func (s *store) update(token string, change func(Tenant) Tenant) (before, after *Tenant, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	before, err = s.byToken(token)
	if err != nil || before == nil {
		return nil, nil, err
	}
	next := change(*before)
	if !next.equal(before.Fields) {
		if err := billing.WriteJSON(s.path(next.Slug), next); err != nil {
			return nil, nil, err
		}
	}
	return before, &next, nil
}

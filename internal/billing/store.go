package billing

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"time"
)

// Directories under Config.DataDir. The events ledger marks applied event ids.
const (
	events        = "events"
	subscriptions = "subscriptions"
	transactions  = "transactions"
)

// apply stores ev once. Paddle does not order deliveries, so an event older
// than the stored state is only recorded in the ledger. The ledger is written
// last: a crash in between is repaired by Paddle's retry.
func (h *Handler) apply(ev event) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	ledger := h.path(events, ev.ID)
	if _, err := os.Stat(ledger); err == nil {
		return nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	switch state := ev.state.(type) {
	case Transaction:
		if err := h.storeTransaction(state); err != nil {
			return err
		}
	case Subscription:
		if err := h.storeSubscription(state); err != nil {
			return err
		}
		if h.OnSubscription != nil {
			if err := h.OnSubscription(ev.Type, state); err != nil {
				return err
			}
		}
	}
	return WriteJSON(ledger, ev)
}

func (h *Handler) storeTransaction(t Transaction) error {
	stored, err := h.Transaction(t.ID)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if t.OccurredAt.Before(stored.OccurredAt) {
		return nil
	}
	return WriteJSON(h.path(transactions, t.ID), t)
}

func (h *Handler) storeSubscription(s Subscription) error {
	stored, err := h.Subscription(s.ID)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	next := s
	if s.OccurredAt.Before(stored.OccurredAt) {
		next = stored
	}
	// Whichever state wins, a period end that only the other one knows still counts.
	for _, known := range []*time.Time{stored.PeriodEndsAt, s.PeriodEndsAt} {
		if next.PeriodEndsAt == nil {
			next.PeriodEndsAt = known
		}
	}
	return WriteJSON(h.path(subscriptions, s.ID), next)
}

// Transaction reads the stored state without waiting for a webhook. The error
// is fs.ErrNotExist when no event for id has arrived.
func (h *Handler) Transaction(id string) (Transaction, error) {
	return read[Transaction](h, transactions, id)
}

// Subscription is like Transaction for a subscription id.
func (h *Handler) Subscription(id string) (Subscription, error) {
	return read[Subscription](h, subscriptions, id)
}

func read[T any](h *Handler, dir, id string) (state T, err error) {
	if !idPattern.MatchString(id) {
		return state, fs.ErrNotExist
	}
	b, err := os.ReadFile(h.path(dir, id))
	if err != nil {
		return state, err
	}
	err = json.Unmarshal(b, &state)
	return state, err
}

func (h *Handler) path(dir, id string) string {
	return filepath.Join(h.cfg.DataDir, dir, id+".json")
}

// WriteJSON replaces path atomically. CreateTemp makes the file 0600.
func WriteJSON(path string, v any) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".pending-")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if err := errors.Join(json.NewEncoder(f).Encode(v), f.Sync(), f.Close()); err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

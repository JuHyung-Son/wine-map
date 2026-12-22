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
	path := h.path(ev.dir, ev.ResourceID)
	stored, err := storedAt(path)
	if err != nil {
		return err
	}
	if !ev.OccurredAt.Before(stored) {
		if err := writeJSON(path, ev.state); err != nil {
			return err
		}
	}
	return writeJSON(ledger, ev)
}

func (h *Handler) path(dir, id string) string {
	return filepath.Join(h.cfg.DataDir, dir, id+".json")
}

// storedAt is when the stored state happened, the zero time if there is none.
func storedAt(path string) (time.Time, error) {
	var state struct {
		OccurredAt time.Time `json:"occurred_at"`
	}
	b, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return time.Time{}, nil
	}
	if err != nil {
		return time.Time{}, err
	}
	err = json.Unmarshal(b, &state)
	return state.OccurredAt, err
}

// writeJSON replaces path atomically. CreateTemp makes the file 0600.
func writeJSON(path string, v any) error {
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

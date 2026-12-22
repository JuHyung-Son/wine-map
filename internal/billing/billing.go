// Package billing connects the B2B plans to Paddle Billing.
//
// It serves the public checkout configuration and keeps the latest state of
// each subscription and transaction, one JSON file each, from signed webhooks.
// Only identifiers, status and totals are stored: no names, cards or payloads.
package billing

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"regexp"
	"sync"
	"time"
)

const maxBody = 1 << 20

// Handled event types and the store directory of the resource they carry.
var handled = map[string]string{
	"subscription.created":   subscriptions,
	"subscription.activated": subscriptions,
	"subscription.updated":   subscriptions,
	"subscription.canceled":  subscriptions,
	"subscription.past_due":  subscriptions,
	"transaction.completed":  transactions,
}

// idPattern guards file names. Simulated events use other prefixes than evt_.
var idPattern = regexp.MustCompile(`^[a-z]+_[a-z0-9]+$`)

// Handler serves the billing endpoints.
type Handler struct {
	// OnSubscription, if set, runs once per new subscription event, after the
	// state is stored and before the event is marked as applied. An error makes
	// Paddle send the event again. It runs with the store locked: it may read
	// through Transaction and Subscription but must not wait for a webhook.
	OnSubscription func(eventType string, s Subscription) error

	cfg Config
	mu  sync.Mutex // serializes writes to the store
}

// New serves cfg, which ParseConfig has already validated.
func New(cfg Config) *Handler { return &Handler{cfg: cfg} }

// Routes registers the endpoints.
func (h *Handler) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/billing/config", h.config)
	mux.HandleFunc("POST /api/paddle/webhook", h.webhook)
}

func (h *Handler) config(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(h.cfg.Public)
}

// webhook answers 2xx only once an event is stored: Paddle retries the rest.
func (h *Handler) webhook(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if h.cfg.WebhookSecret == "" {
		http.Error(w, "webhook not configured", http.StatusServiceUnavailable)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))
	if err != nil {
		code := http.StatusBadRequest
		if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
			code = http.StatusRequestEntityTooLarge
		}
		http.Error(w, "unreadable body", code)
		return
	}
	if !validSignature(r.Header.Get("Paddle-Signature"), body, h.cfg.WebhookSecret, time.Now()) {
		http.Error(w, "invalid signature", http.StatusUnauthorized)
		return
	}
	ev, err := parseEvent(body)
	if err != nil {
		http.Error(w, "invalid event", http.StatusBadRequest)
		return
	}
	if ev == nil {
		return // a type we do not keep
	}
	if err := h.apply(*ev); err != nil {
		log.Printf("paddle webhook: storing %s: %v", ev.ID, err)
		http.Error(w, "storage unavailable", http.StatusInternalServerError)
	}
}

// event is one verified notification reduced to what is stored.
type event struct {
	ID         string    `json:"event_id"`
	Type       string    `json:"event_type"`
	OccurredAt time.Time `json:"occurred_at"`
	ResourceID string    `json:"resource_id"`

	dir   string
	state any
}

// Subscription is the latest known state of one Paddle subscription.
type Subscription struct {
	ID           string        `json:"id"`
	Status       string        `json:"status"`
	CustomerID   string        `json:"customer_id"`
	PriceIDs     []string      `json:"price_ids"`
	ProductIDs   []string      `json:"product_ids"`
	BillingCycle *BillingCycle `json:"billing_cycle"`
	NextBilledAt *time.Time    `json:"next_billed_at"`
	// PeriodEndsAt is the last known end of a billing period. Paddle sends no
	// period once a subscription is canceled, so the store keeps the earlier one.
	PeriodEndsAt    *time.Time       `json:"period_ends_at,omitempty"`
	ScheduledChange *ScheduledChange `json:"scheduled_change"`
	OccurredAt      time.Time        `json:"occurred_at"`
}

// Ended reports whether the customer's access is over at now. A payment that
// is only past due keeps it.
func (s Subscription) Ended(now time.Time) bool {
	if s.Status == "canceled" && (s.PeriodEndsAt == nil || !now.Before(*s.PeriodEndsAt)) {
		return true
	}
	c := s.ScheduledChange
	return c != nil && c.Action == "cancel" && !now.Before(c.EffectiveAt)
}

// BillingCycle is how often a subscription renews.
type BillingCycle struct {
	Interval  string `json:"interval"`
	Frequency int    `json:"frequency"`
}

// ScheduledChange is a pause, resume or cancellation that Paddle will apply later.
type ScheduledChange struct {
	Action      string    `json:"action"`
	EffectiveAt time.Time `json:"effective_at"`
}

// Transaction is one completed payment.
type Transaction struct {
	ID             string   `json:"id"`
	Status         string   `json:"status"`
	CustomerID     string   `json:"customer_id"`
	SubscriptionID string   `json:"subscription_id,omitempty"`
	PriceIDs       []string `json:"price_ids"`
	Currency       string   `json:"currency"`
	// GrandTotal is Paddle's string in the currency's smallest unit.
	GrandTotal string     `json:"grand_total"`
	BilledAt   *time.Time `json:"billed_at"`
	OccurredAt time.Time  `json:"occurred_at"`
}

// parseEvent returns nil without an error for event types that are not kept.
func parseEvent(body []byte) (*event, error) {
	var in struct {
		ID         string          `json:"event_id"`
		Type       string          `json:"event_type"`
		OccurredAt time.Time       `json:"occurred_at"`
		Data       json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(body, &in); err != nil {
		return nil, err
	}
	if in.Type == "" {
		return nil, errors.New("no event type")
	}
	dir, ok := handled[in.Type]
	if !ok {
		return nil, nil
	}
	var data struct {
		ID             string `json:"id"`
		Status         string `json:"status"`
		CustomerID     string `json:"customer_id"`
		SubscriptionID string `json:"subscription_id"`
		Items          []struct {
			Price struct {
				ID        string `json:"id"`
				ProductID string `json:"product_id"`
			} `json:"price"`
		} `json:"items"`
		BillingCycle  *BillingCycle `json:"billing_cycle"`
		NextBilledAt  *time.Time    `json:"next_billed_at"`
		CurrentPeriod struct {
			EndsAt *time.Time `json:"ends_at"`
		} `json:"current_billing_period"`
		ScheduledChange *ScheduledChange `json:"scheduled_change"`
		BilledAt        *time.Time       `json:"billed_at"`
		CurrencyCode    string           `json:"currency_code"`
		Details         struct {
			Totals struct {
				GrandTotal string `json:"grand_total"`
			} `json:"totals"`
		} `json:"details"`
	}
	if err := json.Unmarshal(in.Data, &data); err != nil {
		return nil, err
	}
	if !idPattern.MatchString(in.ID) || !idPattern.MatchString(data.ID) || data.Status == "" || in.OccurredAt.IsZero() {
		return nil, errors.New("missing or malformed field")
	}
	priceIDs, productIDs := []string{}, []string{}
	for _, item := range data.Items {
		priceIDs = append(priceIDs, item.Price.ID)
		productIDs = append(productIDs, item.Price.ProductID)
	}
	ev := &event{ID: in.ID, Type: in.Type, OccurredAt: in.OccurredAt, ResourceID: data.ID, dir: dir}
	if dir == transactions {
		ev.state = Transaction{
			ID: data.ID, Status: data.Status, CustomerID: data.CustomerID, SubscriptionID: data.SubscriptionID,
			PriceIDs: priceIDs, Currency: data.CurrencyCode, GrandTotal: data.Details.Totals.GrandTotal,
			BilledAt: data.BilledAt, OccurredAt: in.OccurredAt,
		}
	} else {
		ev.state = Subscription{
			ID: data.ID, Status: data.Status, CustomerID: data.CustomerID, PriceIDs: priceIDs, ProductIDs: productIDs,
			BillingCycle: data.BillingCycle, NextBilledAt: data.NextBilledAt,
			PeriodEndsAt: data.CurrentPeriod.EndsAt, ScheduledChange: data.ScheduledChange,
			OccurredAt: in.OccurredAt,
		}
	}
	return ev, nil
}

package onboarding

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"winemap/internal/billing"
	"winemap/internal/contact"
)

const (
	maxBody     = 32 << 10
	tokenLength = 43 // 32 bytes in base64url without padding
)

var txnPattern = regexp.MustCompile(`^txn_[a-z0-9]{1,64}$`)

// Handler serves /api/onboarding and answers what the static handler and the
// webhook need to know about customer pages.
type Handler struct {
	Now func() time.Time

	billing  *billing.Handler
	tenants  store
	spoolDir string
}

// New keeps tenants under paddleDir, beside the payments they belong to, and
// spools mail into spoolDir (see package contact).
func New(b *billing.Handler, paddleDir, spoolDir string) *Handler {
	return &Handler{Now: time.Now, billing: b, tenants: store{dir: filepath.Join(paddleDir, "tenants")}, spoolDir: spoolDir}
}

// Routes registers the endpoints.
func (h *Handler) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/onboarding", h.get)
	mux.HandleFunc("POST /api/onboarding", h.create)
	mux.HandleFunc("PUT /api/onboarding", h.update)
	mux.HandleFunc("GET /api/onboarding/site/{slug}", h.site)
}

// refusal is an answer other than success that the page knows how to show.
type refusal struct {
	code int
	body any
}

func (r *refusal) Error() string { return http.StatusText(r.code) }

func refuse(code int, reason string) *refusal {
	return &refusal{code, map[string]string{"error": reason}}
}

func exists(slug string) *refusal {
	return &refusal{http.StatusConflict, map[string]string{"error": "exists", "slug": slug}}
}

func invalid(code int, fields map[string]string) *refusal {
	return &refusal{code, map[string]any{"error": "invalid", "fields": fields}}
}

var (
	pending  = &refusal{http.StatusAccepted, map[string]string{"mode": "pending"}}
	notFound = refuse(http.StatusNotFound, "not_found")
)

func reply(w http.ResponseWriter, code int, body any) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(body)
}

// fail answers err. Errors of this package and of the file system name slugs
// and paths, never an address or a token.
func fail(w http.ResponseWriter, err error) {
	if r := (*refusal)(nil); errors.As(err, &r) {
		reply(w, r.code, r.body)
		return
	}
	log.Printf("onboarding: %v", err)
	reply(w, http.StatusInternalServerError, map[string]string{"error": "unavailable"})
}

func decode(w http.ResponseWriter, r *http.Request, to any) error {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		return refuse(http.StatusUnsupportedMediaType, "not_json")
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBody))
	dec.DisallowUnknownFields()
	err := dec.Decode(to)
	if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
		return refuse(http.StatusRequestEntityTooLarge, "too_large")
	}
	if err != nil || dec.More() {
		return refuse(http.StatusBadRequest, "bad_request")
	}
	return nil
}

// checkout returns the payment behind id and its plan, or the refusal that
// says why no page can be set up for it.
func (h *Handler) checkout(id string) (txn billing.Transaction, plan string, err error) {
	if !txnPattern.MatchString(id) {
		return txn, "", refuse(http.StatusBadRequest, "bad_txn")
	}
	txn, err = h.billing.Transaction(id)
	if errors.Is(err, fs.ErrNotExist) || err == nil && txn.SubscriptionID == "" {
		return txn, "", pending
	}
	if err != nil {
		return txn, "", err
	}
	owned, err := h.tenants.byPayment(txn.ID, txn.SubscriptionID)
	if err != nil {
		return txn, "", err
	}
	if owned != nil {
		return txn, "", exists(owned.Slug)
	}
	sub, err := h.subscription(txn.SubscriptionID)
	if err != nil {
		return txn, "", err
	}
	if sub.Ended(h.Now()) {
		return txn, "", refuse(http.StatusGone, "ended")
	}
	return txn, h.billing.Plan(append(sub.PriceIDs, txn.PriceIDs...)...), nil
}

// subscription is the zero value, which has not ended, until an event arrives.
func (h *Handler) subscription(id string) (billing.Subscription, error) {
	sub, err := h.billing.Subscription(id)
	if errors.Is(err, fs.ErrNotExist) {
		return billing.Subscription{}, nil
	}
	return sub, err
}

func (h *Handler) effective(t Tenant) (Status, error) {
	sub, err := h.subscription(t.SubscriptionID)
	return effective(t, sub, h.Now()), err
}

type editView struct {
	Mode   string `json:"mode"`
	Slug   string `json:"slug"`
	Plan   string `json:"plan"`
	Status Status `json:"status"`
	Fields
}

func (h *Handler) replyEdit(w http.ResponseWriter, t Tenant) {
	status, err := h.effective(t)
	if err != nil {
		fail(w, err)
		return
	}
	reply(w, http.StatusOK, editView{Mode: "edit", Slug: t.Slug, Plan: t.Plan, Status: status, Fields: t.Fields})
}

func (h *Handler) get(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if !q.Has("token") {
		_, plan, err := h.checkout(q.Get("txn"))
		if err != nil {
			fail(w, err)
			return
		}
		reply(w, http.StatusOK, map[string]string{"mode": "setup", "plan": plan})
		return
	}
	t, err := h.tenants.byToken(q.Get("token"))
	if err == nil && t == nil {
		err = notFound
	}
	if err != nil {
		fail(w, err)
		return
	}
	h.replyEdit(w, *t)
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Txn  string `json:"txn"`
		Slug string `json:"slug"`
		Lang string `json:"lang"`
		Fields
	}
	if err := decode(w, r, &in); err != nil {
		fail(w, err)
		return
	}
	txn, plan, err := h.checkout(in.Txn)
	if err != nil {
		fail(w, err)
		return
	}
	fields, codes := normalize(in.Fields)
	if code := checkSlug(in.Slug); code != "" {
		codes["slug"] = code
	}
	if len(codes) > 0 {
		fail(w, invalid(http.StatusBadRequest, codes))
		return
	}
	if _, ok := welcomeText[in.Lang]; !ok {
		in.Lang = "en"
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		fail(w, err)
		return
	}
	now := h.Now().UTC()
	t := Tenant{
		Slug: in.Slug, Fields: fields, Lang: in.Lang, Plan: plan, Status: Template,
		TransactionID: txn.ID, SubscriptionID: txn.SubscriptionID, CustomerID: txn.CustomerID,
		ManageToken: base64.RawURLEncoding.EncodeToString(secret[:]), CreatedAt: now, UpdatedAt: now,
	}
	if err := h.tenants.create(t); err != nil {
		fail(w, err)
		return
	}
	emailed := h.send(t.Slug, welcome(t, now))
	h.send(t.Slug, created(t, now))
	reply(w, http.StatusCreated, struct {
		Slug        string `json:"slug"`
		ManageToken string `json:"manage_token"`
		Emailed     bool   `json:"emailed"`
	}{t.Slug, t.ManageToken, emailed})
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token string `json:"token"`
		Fields
	}
	if err := decode(w, r, &in); err != nil {
		fail(w, err)
		return
	}
	fields, codes := normalize(in.Fields)
	if len(codes) > 0 {
		fail(w, invalid(http.StatusBadRequest, codes))
		return
	}
	now := h.Now().UTC()
	before, after, err := h.tenants.update(in.Token, func(t Tenant) Tenant {
		t = edited(t, fields)
		t.UpdatedAt = now
		return t
	})
	if err == nil && after == nil {
		err = notFound
	}
	if err != nil {
		fail(w, err)
		return
	}
	// A request the page does not take over by itself still reaches the operator.
	if !fields.equal(before.Fields) {
		h.send(after.Slug, changed(*before, *after, fields, now))
	}
	h.replyEdit(w, *after)
}

func (h *Handler) site(w http.ResponseWriter, r *http.Request) {
	t, err := h.tenants.load(r.PathValue("slug"))
	if errors.Is(err, fs.ErrNotExist) {
		err = notFound
	}
	if err != nil {
		fail(w, err)
		return
	}
	status, err := h.effective(t)
	switch {
	case err != nil:
		fail(w, err)
	case status == Inactive:
		reply(w, http.StatusOK, map[string]Status{"status": Inactive})
	default:
		reply(w, http.StatusOK, struct {
			Slug   string `json:"slug"`
			Name   string `json:"name"`
			Region string `json:"region"`
			Status Status `json:"status"`
		}{t.Slug, t.Name, t.Region, status})
	}
}

// send spools mail about the page at slug and reports whether that worked. The
// page is already stored, so a failure is not the customer's to repeat.
func (h *Handler) send(slug string, mail any) bool {
	err := contact.Spool(h.spoolDir, h.Now(), mail)
	if err != nil {
		log.Printf("onboarding: spooling mail for %s: %v", slug, err)
	}
	return err == nil
}

// Page describes /w/{slug} to the static handler: whether the finished custom
// page is due instead of the template, and which other origins may frame it.
func (h *Handler) Page(slug string) (custom bool, frameOrigins []string, ok bool) {
	t, err := h.tenants.load(slug)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) {
			log.Printf("onboarding: page: %v", err)
		}
		return false, nil, false
	}
	status, err := h.effective(t)
	if err != nil {
		log.Printf("onboarding: page %s: %v", slug, err)
		return false, nil, false
	}
	for _, host := range t.Domains {
		frameOrigins = append(frameOrigins, "https://"+host)
	}
	return status == Custom, frameOrigins, true
}

// NotifySubscription tells the operator about a billing event. An error makes Paddle
// send the event again. It is meant for billing.Handler.OnSubscription.
func (h *Handler) NotifySubscription(eventType string, sub billing.Subscription) error {
	t, err := h.tenants.find(func(t Tenant) bool { return t.SubscriptionID == sub.ID })
	if err != nil {
		return err
	}
	stored, err := h.subscription(sub.ID)
	if err != nil {
		return err
	}
	now := h.Now().UTC()
	status := Status("")
	if t != nil {
		status = effective(*t, stored, now)
	}
	return contact.Spool(h.spoolDir, now,
		subscriptionChanged(eventType, sub, h.billing.Plan(sub.PriceIDs...), stored.PeriodEndsAt, t, status, now))
}

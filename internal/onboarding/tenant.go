// Package onboarding lets a customer who paid through Paddle set up a public
// /w/{slug} map, edit it later through a private link, and get a welcome email.
//
// One JSON file per customer page is the only record. The operator edits the
// same file by hand, so it is read again for every request.
package onboarding

import (
	"cmp"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"winemap/internal/billing"
)

// Status of a customer page.
type Status string

const (
	// Template is the page every customer starts with.
	Template Status = "template"
	// Custom is a page whose parcels and branding the operator has finished.
	Custom Status = "custom"
	// Inactive is a page that shows only that it is unavailable.
	Inactive Status = "inactive"
)

// Fields are what the customer fills in and may change later.
type Fields struct {
	Name    string   `json:"name"`
	Region  string   `json:"region"`
	Domains []string `json:"domains"`
	Email   string   `json:"email"`
	Website string   `json:"website"`
	Notes   string   `json:"notes"`
}

func (f Fields) equal(g Fields) bool {
	return f.Name == g.Name && f.Region == g.Region && slices.Equal(f.Domains, g.Domains) &&
		f.Email == g.Email && f.Website == g.Website && f.Notes == g.Notes
}

// Tenant is one customer page as stored.
type Tenant struct {
	Slug string `json:"slug"`
	Fields
	Lang string `json:"lang"`
	Plan string `json:"plan"`
	// Status is what the operator set. Visitors get the effective status.
	Status         Status    `json:"status"`
	TransactionID  string    `json:"transaction_id"`
	SubscriptionID string    `json:"subscription_id"`
	CustomerID     string    `json:"customer_id"`
	ManageToken    string    `json:"manage_token"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// effective is the status visitors get. It is derived and never stored, so the
// order of webhooks does not matter and a withdrawn cancellation needs no repair.
func effective(t Tenant, sub billing.Subscription, now time.Time) Status {
	if sub.Ended(now) {
		return Inactive
	}
	return t.Status
}

// edited applies a customer's edit. Name and region belong to the operator
// once the page has left the template.
func edited(t Tenant, f Fields) Tenant {
	if t.Status != Template {
		f.Name, f.Region = t.Name, t.Region
	}
	t.Fields = f
	return t
}

// Regions are the RegionId values of web/src/regions.ts.
var Regions = []string{
	"burgundy", "bordeaux", "rhone", "champagne", "alsace", "beaujolais", "loire", "jura", "languedoc", "roussillon",
	"provence", "sud-ouest", "savoie", "corse", "napa", "sonoma", "willamette", "priorat", "ribera", "rioja", "galicia",
	"barolo", "barbaresco", "chianti-classico", "barossa", "adelaide-hills", "hunter", "mclaren-vale", "margaret-river",
	"yarra-valley", "tasmania", "great-southern", "etna",
	"paso-robles", "santa-barbara", "walla-walla", "finger-lakes", "us-ava",
	"mosel", "pfalz", "rheinhessen", "nahe", "ahr", "rheingau", "franken", "baden",
	"douro", "vinho-verde", "dao", "madeira", "portugal", "wachau", "kamptal", "kremstal", "austria", "montalcino", "bolgheri", "montepulciano", "alto-adige", "soave", "valpolicella", "conegliano-valdobbiadene", "franciacorta", "maipo", "colchagua", "uco-valley", "mendoza", "chile-wine", "argentina-wine",
	"marlborough", "central-otago", "hawkes-bay", "new-zealand", "stellenbosch", "swartland", "walker-bay", "south-africa",
}

// reserved slugs are pages and files of the site, or names it may need.
var reserved = []string{
	"admin", "api", "assets", "business", "demo", "edit", "embed", "new", "onboarding", "preview",
	"static", "support", "template", "test", "winegis", "www",
}

const (
	maxName    = 120
	maxWebsite = 500
	maxNotes   = 2000
	maxEmail   = 254
	maxDomains = 10
)

var (
	slugPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	// emailPattern is the check of deploy/terraform/contact_notify/email_build.py,
	// which refuses to send to anything else.
	emailPattern = regexp.MustCompile("^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*" +
		`@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$`)
	// hostPattern wants a name that starts with a letter after the last dot,
	// which leaves out every spelling of an IPv4 address.
	hostPattern = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$`)
)

func validSlug(s string) bool { return len(s) >= 3 && len(s) <= 40 && slugPattern.MatchString(s) }

// checkSlug returns an error code, or "".
func checkSlug(s string) string {
	switch {
	case s == "":
		return "required"
	case !validSlug(s):
		return "invalid"
	case slices.Contains(reserved, s):
		return "reserved"
	}
	return ""
}

// normalize cleans f and returns an error code for each field that is wrong.
func normalize(f Fields) (Fields, map[string]string) {
	domains, domainCode := hostnames(f.Domains)
	f = Fields{
		Name: oneLine(f.Name), Region: strings.TrimSpace(f.Region), Domains: domains,
		Email: strings.TrimSpace(f.Email), Website: text(f.Website), Notes: text(f.Notes),
	}
	codes := map[string]string{
		"name":    cmp.Or(missing(f.Name), tooLong(f.Name, maxName)),
		"region":  missing(f.Region),
		"domains": domainCode,
		"email":   missing(f.Email),
		"website": tooLong(f.Website, maxWebsite),
		"notes":   tooLong(f.Notes, maxNotes),
	}
	if f.Region != "" && !slices.Contains(Regions, f.Region) {
		codes["region"] = "unknown"
	}
	if f.Email != "" && (len(f.Email) > maxEmail || !emailPattern.MatchString(f.Email)) {
		codes["email"] = "invalid"
	}
	for field, code := range codes {
		if code == "" {
			delete(codes, field)
		}
	}
	return f, codes
}

func missing(s string) string {
	if s == "" {
		return "required"
	}
	return ""
}

func tooLong(s string, limit int) string {
	if utf8.RuneCountInString(s) > limit {
		return "too_long"
	}
	return ""
}

func hostnames(raw []string) (hosts []string, code string) {
	hosts = []string{}
	for _, s := range raw {
		if strings.TrimSpace(s) == "" {
			continue
		}
		host, ok := hostname(s)
		if !ok {
			code = "invalid"
		} else if !slices.Contains(hosts, host) {
			hosts = append(hosts, host)
		}
	}
	if code == "" && len(hosts) > maxDomains {
		code = "too_many"
	}
	return hosts, code
}

// hostname reduces an address such as https://www.valmont.example/map to its
// host. Only plain ASCII names pass, because the result goes into a header.
func hostname(s string) (string, bool) {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.TrimPrefix(strings.TrimPrefix(s, "https://"), "http://")
	if i := strings.IndexAny(s, "/?#"); i >= 0 {
		s = s[:i]
	}
	if host, port, ok := strings.Cut(s, ":"); ok && strings.Trim(port, "0123456789") == "" {
		s = host
	}
	return s, len(s) <= 253 && hostPattern.MatchString(s) && !strings.HasSuffix(s, ".localhost")
}

// oneLine keeps a value from adding lines to a mail or its subject.
func oneLine(s string) string {
	return strings.Join(strings.FieldsFunc(s, func(r rune) bool { return unicode.IsSpace(r) || unicode.IsControl(r) }), " ")
}

func text(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) && r != '\n' && r != '\t' {
			return -1
		}
		return r
	}, s))
}

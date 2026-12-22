package billing

import (
	"errors"
	"fmt"
	"strings"
)

// Config is the PADDLE_* environment, read once at startup.
type Config struct {
	Public        PublicConfig
	WebhookSecret string
	DataDir       string
}

// PublicConfig is what browsers receive, so it must never hold a secret.
type PublicConfig struct {
	Enabled     bool   `json:"enabled"`
	Environment string `json:"environment"`
	ClientToken string `json:"clientToken"`
	Prices      struct {
		Standard planPrices `json:"standard"`
		Pro      planPrices `json:"pro"`
		Importer planPrices `json:"importer"`
	} `json:"prices"`
}

// Plan names the plan that one of priceIDs belongs to, or "" when none is configured.
func (h *Handler) Plan(priceIDs ...string) string {
	prices := h.cfg.Public.Prices
	for _, id := range priceIDs {
		if id == "" {
			continue
		}
		for _, plan := range []struct {
			name string
			planPrices
		}{{"standard", prices.Standard}, {"pro", prices.Pro}, {"importer", prices.Importer}} {
			if id == plan.Monthly || id == plan.Yearly {
				return plan.name
			}
		}
	}
	return ""
}

type planPrices struct {
	Monthly string `json:"monthly"`
	Yearly  string `json:"yearly"`
}

// tokenPrefix by environment. Requiring it also keeps a server API key, pasted
// into the wrong variable, from being published.
var tokenPrefix = map[string]string{"sandbox": "test_", "production": "live_"}

// ParseConfig reads the environment. With an error the checkout is disabled and
// the rest of the Config still works. Errors name variables, never values.
func ParseConfig(getenv func(string) string) (Config, error) {
	get := func(key string) string { return strings.TrimSpace(getenv(key)) }
	cfg := Config{WebhookSecret: get("PADDLE_WEBHOOK_SECRET"), DataDir: get("PADDLE_DATA_DIR")}
	if cfg.DataDir == "" {
		cfg.DataDir = ".data/paddle"
	}
	env := get("PADDLE_ENV")
	if env == "" {
		env = "sandbox"
	}
	prefix, ok := tokenPrefix[env]
	if !ok {
		return cfg, errors.New("PADDLE_ENV must be sandbox or production")
	}
	cfg.Public.Environment = env

	public := PublicConfig{Enabled: true, Environment: env}
	vars := []struct {
		name string
		to   *string
	}{
		{"PADDLE_CLIENT_TOKEN", &public.ClientToken},
		{"PADDLE_PRICE_STANDARD_MONTHLY", &public.Prices.Standard.Monthly},
		{"PADDLE_PRICE_STANDARD_YEARLY", &public.Prices.Standard.Yearly},
		{"PADDLE_PRICE_PRO_MONTHLY", &public.Prices.Pro.Monthly},
		{"PADDLE_PRICE_PRO_YEARLY", &public.Prices.Pro.Yearly},
		{"PADDLE_PRICE_IMPORTER_MONTHLY", &public.Prices.Importer.Monthly},
		{"PADDLE_PRICE_IMPORTER_YEARLY", &public.Prices.Importer.Yearly},
	}
	var missing []string
	for _, v := range vars {
		if *v.to = get(v.name); *v.to == "" {
			missing = append(missing, v.name)
		}
	}
	switch {
	case len(missing) == len(vars):
		return cfg, nil // Paddle is not set up here
	case len(missing) > 0:
		return cfg, fmt.Errorf("not set: %s", strings.Join(missing, ", "))
	case !strings.HasPrefix(public.ClientToken, prefix):
		return cfg, fmt.Errorf("PADDLE_CLIENT_TOKEN must start with %s when PADDLE_ENV is %s", prefix, env)
	}
	cfg.Public = public
	return cfg, nil
}

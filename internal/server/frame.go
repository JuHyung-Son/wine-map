package server

import (
	"net/http"
	"path"
	"strings"
)

// Keys are exact paths unless they end in / (subtree). Most specific wins.
// Only add contracted HTTPS origins, never values from request headers.
type frameAllowlist map[string][]string

var frameAncestors = frameAllowlist{}

func (a frameAllowlist) origins(p string) []string {
	if len(a) == 0 || (p != "/" && path.Clean(p) != strings.TrimSuffix(p, "/")) {
		return nil
	}
	if origins, ok := a[p]; ok {
		return origins
	}
	var longest string
	for prefix := range a {
		if strings.HasSuffix(prefix, "/") && strings.HasPrefix(p, prefix) && len(prefix) > len(longest) {
			longest = prefix
		}
	}
	return a[longest]
}

func setFrameHeaders(h http.Header, origins []string) {
	ancestors := "frame-ancestors 'self'"
	if len(origins) == 0 {
		h.Set("X-Frame-Options", "SAMEORIGIN")
	} else {
		ancestors += " " + strings.Join(origins, " ")
		h.Del("X-Frame-Options")
	}

	const csp = "Content-Security-Policy"
	if len(h.Values(csp)) == 0 {
		h.Set(csp, ancestors)
		return
	}
	// Keep independent policies separate even when combined into one header.
	policies := strings.Split(strings.Join(h.Values(csp), ","), ",")
	for i, policy := range policies {
		var directives []string
		for directive := range strings.SplitSeq(policy, ";") {
			fields := strings.Fields(directive)
			if len(fields) > 0 && !strings.EqualFold(fields[0], "frame-ancestors") {
				directives = append(directives, strings.TrimSpace(directive))
			}
		}
		policies[i] = strings.Join(append(directives, ancestors), "; ")
	}
	h.Set(csp, strings.Join(policies, ", "))
}

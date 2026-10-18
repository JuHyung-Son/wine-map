# Champagne production deployment — 2026-10-18

User approved production deployment. No commit, push or merge was performed.

- Code release: `bceedb779742` (content hash, `ALLOW_UNCOMMITTED=1`).
- Data: `20261018-champagne-141707`.
- Previous code: `c21e5f1c632f`.
- Previous data: `20261018-rhone-canopy-4e322129378f`.
- New S3 data version copied the previous production data and added local `champagne/` only; existing regional data was not replaced with locally rebuilt files. Previous S3 versions retained.
- Switched data using `winemap-data`, then deployed code with `deploy/release.sh`.
- CloudFront invalidation `I1NOMNYIO2BI9TS0UE24RAOT8O` completed.
- Server active; actual release/data links checked; 17 GB disk free afterward.
- Actual loader: 85 producers, 566 wines across regions.

## Checks

- `go build ./...`, `go test ./...`, `go vet ./...`: pass.
- Web production build and 37 tests: pass (unit tests preceding deployment).
- Champagne data tests: 2 pass.
- Local `champagne-consistency.mjs`: pass.
- Production `champagne-content.mjs https://winegis.com`: all 24 producer and 227 wine APIs, desktop/mobile search and wine details, English text checks pass.
- Production `champagne-guide.mjs https://winegis.com`: districts, village/wine navigation, unselected lieu labels and click, hidden parcel IDs, English source details pass.
- `staticcheck` unavailable on this machine; not run.

Health retries briefly reported connection refused during service restart, then succeeded. No claim of zero-downtime deployment.

## Recovery

The previous release and previous data directory are retained. If rollback is required, restore the previous code first (compatible with both data sets) using the existing deploy command, then restore the previous data version and invalidate CloudFront. New content depends on Champagne data, so do not restore old data while the new code/content remains active.

INAO parcel qualification remains unconfirmed. Release-specific optional claims and unsupported lieu/release records remain excluded as described in README.md.

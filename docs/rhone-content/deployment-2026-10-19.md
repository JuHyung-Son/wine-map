# Rhône production deployment — 2026-10-19 KST

User authorized Rhône-only content merge, validation, then production deployment. No commit/push/merge performed.

- Release: `baae647d7f35` (content hash; ALLOW_UNCOMMITTED=1).
- Previous release / rollback target: `bceedb779742` retained.
- Data version unchanged: `20261018-champagne-141707`. No map-data upload or switch.
- CloudFront invalidation `IBY2ZEFQTVT9D8XFGKGV0RPXPV` completed.
- Active server and release/data symlinks checked. Actual loader: 150 producers / 1,303 wines across all regions.
- Rhône: 71 producers / 777 wines, 43 BAN housenumber coordinates with evidence. Historical-only 18 wines excluded. All prior Rhône IDs retained; non-Rhône content verified unchanged by decoded JSON comparison.

## Verification completed

- `go build`, `go test ./...`, `go vet ./...` pass; source provenance regression added.
- Web build and 37 unit tests pass, including all English notes' Korean translation coverage.
- Local `rhone-content.mjs`, `rhone-language.mjs`, `champagne-guide.mjs` pass.
- Production `rhone-content.mjs https://winegis.com`: all 71 producer searches, 71 producer APIs and 777 wine APIs, AOC links, secondary-source badges, desktop/mobile and KO/EN navigation pass.
- Production `champagne-guide.mjs https://winegis.com`: district/village/wine flow, unselected lieu labels/click and English source details pass.
- No page errors in these browser flows.

Health check briefly saw connection refused during restart, then passed. No zero-downtime claim.

## Limits

Research is incomplete, particularly southern Rhône. The 1,335 research sources were not individually re-fetched during integration; source notes and coverage files preserve their scope and uncertainty. Registration is not current availability. Staticcheck is unavailable locally and was not run. No unrelated source-checkout features or region data were merged.

Rollback, if needed: deploy the retained previous release with existing tooling and invalidate CDN. Map data need not change.

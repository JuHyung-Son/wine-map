# Rhône integration — 2026-10-19

Input: `/Users/juhyung/projects/wine-map/.tmp/rhone/delivery/` and that checkout's `content/producers.json`, supplied as the 2026-10-18 23:35 research snapshot.

## Scope

Only producer records with `region: rhone` were merged. Existing six producers and 40 wine IDs retained; other regions' JSON content remains byte-equivalent after JSON decoding. Result: 71 Rhône producers, 777 wines; all-region total 150 producers / 1,303 wines.

The 18 `past_confirmed` delivery wines are excluded from service records. The 777 include 718 `current_catalog` and 59 `unknown` delivery statuses; registration is not a claim of present commercial availability. Official catalog coverage is complete for 51 producers, partial for 20; southern Rhône remains incomplete.

## Display changes required by the data

- Propagate and validate `official` / `secondary` provenance through producer, wine and place-wine APIs and trust badges. 79 wines are secondary sourced.
- Display wine notes so vintage-specific blends, archive-based evidence, conflicting sources and unknowns are not silently omitted.
- Copy existing Korean note translations only for imported Rhône notes; add 239 missing translations. Preserve original source notes in English mode.
- Preserve source URLs, coordinates and coordinate evidence. No invented map points.
- No unrelated code from the source checkout was copied (no Library, AVA, other-region content or search refactor).

`status.csv`, `sources.csv`, `periods.csv` retain research provenance. `import-report.json` records source hash and merge assertions. These sources have not all been re-opened in this integration; the original research remains the factual evidence base.

## Verification

- Go tests cover source-type inheritance, explicit override, place-list propagation and invalid enum rejection.
- `web/scripts/rhone-content.mjs` checks all producer/wine APIs, all producer searches, AOC reference resolution, desktop/mobile secondary-source badges and KO/EN navigation.
- `champagne-guide.mjs` and `rhone-language.mjs` provide map/navigation/locale regressions.
- Production deployment and outcome recorded separately after checks pass. No commit/push/merge requested.

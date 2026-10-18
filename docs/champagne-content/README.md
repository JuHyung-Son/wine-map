# Champagne content import — 2026-10-18

Local service integration of the separate champagne-content-research output.

- 24 Champagne producers / 227 cuvées total (21 producers / 223 cuvées added).
- Existing IDs retained; non-Champagne producer content unchanged by this import.
- District and 17 village descriptions merged into the existing guide, preserving navigation geometry and colors.
- Source-backed commune references use the existing `commune:<INSEE>` resolver. These are origin links, not parcel ownership or complete blend declarations.
- 78 cuvées carried release-specific, incomplete-origin, or other research caveats. Their optional grapes/origins are deferred rather than displayed without that scope. Names, colour, source and available style remain. `import-report.json` records each deferred field and reason.
- The conflicting Chouilly parcel count and technical Vitryat research caveat are not published as guide content.
- Lieu-dit links and release/vintage records are not imported: they need a separate supported data model and interface.
- No invented coordinates; producers without coordinates remain searchable but gain no map pin.
- This is the collected catalog, not an exhaustive Champagne directory or confirmation of current commercial availability.

## Audit

`evidence.jsonl` and `unresolved.json` preserve research provenance, not independently re-fetched web verification. `import-report.json` pins the input hashes. Exact field/evidence matching was checked on import.

## Local validation

- Go server package tests and server build passed.
- Web production build and 37 unit tests passed.
- Actual server startup loaded 85 producers / 566 wines across all regions.
- All 24 Champagne producer endpoints and 227 wine endpoints returned 200.
- `champagne-guide.mjs`: district → village → wine, unselected named-place labels, label click, English details passed.
- `champagne-content.mjs`: repeatable full API audit and new-producer search → wine details in desktop/mobile, with English text check.

No production deployment is included.

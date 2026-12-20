#!/usr/bin/env python3
"""Replay issue #9 from the repo root: python3 scripts/apply_rvf_ban_pins.py."""

import csv
import json
from pathlib import Path

CHECKED = "2026-12-20"
REVIEW = Path(f"docs/france10-rvf-ban-locations-{CHECKED}.csv")
PRODUCERS = Path("content/producers.json")
REGIONS = {
    "alsace", "beaujolais", "loire", "jura", "languedoc",
    "roussillon", "provence", "sud-ouest", "savoie", "corse",
}


def main():
    with REVIEW.open(encoding="utf-8", newline="") as f:
        accepted = [row for row in csv.DictReader(f) if row["decision"] == "accept"]
    if len(accepted) != 245 or len({row["id"] for row in accepted}) != 245:
        raise SystemExit("Expected 245 distinct accepted producers")

    raw = PRODUCERS.read_text(encoding="utf-8")
    data = json.loads(raw)
    if json.dumps(data, indent=2, ensure_ascii=False) + "\n" != raw:
        raise SystemExit("Unexpected producers.json formatting")
    by_id = {p["id"]: p for p in data}
    added = 0
    for row in accepted:
        p = by_id[row["id"]]
        if (row["ban_type"] != "housenumber" or row["region"] not in REGIONS
                or p["region"] != row["region"] or p["name"] != row["name"]):
            raise SystemExit(f"Review mismatch for {p['id']}")
        pin = {
            "address": p.get("address", row["ban_label"]),
            "lonlat": [float(row["lon"]), float(row["lat"])],
            "coord_src": "rvf-ban-housenumber",
            "coord_evidence": (
                f"{row['rvf_url']} · RVF public address ({row['rvf_address']}), checked {CHECKED}. "
                f"BAN housenumber {row['ban_id']} (Licence Ouverte), {row['ban_label']}. "
                "Not a verified entrance."
            ),
        }
        if p["lonlat"] is not None:
            if all(p.get(k) == v for k, v in pin.items()):
                continue
            raise SystemExit(f"Refusing to overwrite coordinates for {p['id']}")
        # Keep location fields together before the wine list.
        wines = p.pop("wines")
        del p["lonlat"]
        p.update(pin)
        p["wines"] = wines
        added += 1

    if added:
        PRODUCERS.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"added={added} skipped_already_applied={len(accepted) - added}")


if __name__ == "__main__":
    main()

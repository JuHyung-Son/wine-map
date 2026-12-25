#!/usr/bin/env python3
"""Replay issue #9 round 4 from the repo root: python3 scripts/apply_france10_r4_pins.py."""

import csv
import json
import re
from pathlib import Path

CHECKED = "2026-12-25"
REVIEW = Path("docs/france10-r4-locations-2026-12-24.csv")
PRODUCERS = Path("content/producers.json")
EXPECTED = 82
REGIONS = {
    "alsace", "beaujolais", "loire", "jura", "languedoc",
    "roussillon", "provence", "sud-ouest", "savoie", "corse",
}
SOURCES = {
    "producer-site": ("ban-housenumber", "Producer address"),
    "rvf": ("rvf-ban-housenumber", "RVF public address"),
    "sirene": ("ban-housenumber", "SIRENE registered address"),
    "agence-bio": ("ban-housenumber", "Agence Bio directory address"),
}


def pin(row):
    coord_src, label = SOURCES[row["evidence"]]
    number = re.match(r"\d+", row["ban_label"])
    postcode = re.search(r"\b\d{5}\b", row["ban_label"])
    if (row["ban_type"] != "housenumber" or not number or not postcode
            or not re.search(rf"\b{number[0]}(?!\d)", row["source_address"])
            or postcode[0] not in row["source_address"]):
        raise SystemExit(f"Not an exact house number: {row['id']}")
    return {
        "address": row["ban_label"],
        "lonlat": [float(row["lon"]), float(row["lat"])],
        "coord_src": coord_src,
        "coord_evidence": (
            f"{row['evidence_url']} · {label} ({row['source_address']}), checked {CHECKED}. "
            f"BAN housenumber {row['ban_id']} (Licence Ouverte), {row['ban_label']}. "
            "Not a verified entrance."
        ),
    }


def main():
    with REVIEW.open(encoding="utf-8", newline="") as f:
        accepted = [row for row in csv.DictReader(f) if row["decision"] == "accept"]
    if len(accepted) != EXPECTED or len({row["id"] for row in accepted}) != EXPECTED:
        raise SystemExit(f"Expected {EXPECTED} distinct accepted producers")

    raw = PRODUCERS.read_text(encoding="utf-8")
    data = json.loads(raw)
    if json.dumps(data, indent=2, ensure_ascii=False) + "\n" != raw:
        raise SystemExit("Unexpected producers.json formatting")
    by_id = {p["id"]: p for p in data}
    added = 0
    for row in accepted:
        p = by_id[row["id"]]
        if row["region"] not in REGIONS or p["region"] != row["region"] or p["name"] != row["name"]:
            raise SystemExit(f"Review mismatch for {p['id']}")
        location = pin(row)
        if p["lonlat"] is not None:
            if all(p.get(k) == v for k, v in location.items()):
                continue
            raise SystemExit(f"Refusing to overwrite coordinates for {p['id']}")
        # Keep location fields together before the wine list.
        wines = p.pop("wines")
        del p["lonlat"]
        p.update(location)
        p["wines"] = wines
        added += 1

    if added:
        PRODUCERS.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"added={added} skipped_already_applied={len(accepted) - added}")


if __name__ == "__main__":
    main()

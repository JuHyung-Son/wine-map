#!/usr/bin/env python3
"""Replay issue #9 round 5 from the repo root: python3 scripts/apply_france10_r5_pins.py.

Same rules and record layout as round 4; only the review table differs.
"""

from pathlib import Path

import apply_france10_r4_pins as pins

pins.CHECKED = "2026-12-26"
pins.REVIEW = Path("docs/france10-r5-locations-2026-12-26.csv")
pins.EXPECTED = 23

if __name__ == "__main__":
    pins.main()

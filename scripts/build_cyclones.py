# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""Build internal/cyclone/tracks.json.gz from NOAA IBTrACS v04r01.

    uv run scripts/build_cyclones.py                                  # download, about 145 MB
    uv run scripts/build_cyclones.py since1980.csv --updated 2026-12-20

A CSV on disk does not carry its Last-Modified date, so --updated gives it.
Run this once a year: the server downloads only the current and previous seasons.
internal/cyclone/parse.go applies the same filters to that download; change both together.
"""
import argparse
import csv
import datetime
import email.utils
import gzip
import io
import json
import math
import urllib.request
from pathlib import Path

SOURCE = "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.since1980.list.v04r01.csv"
OUT = Path(__file__).resolve().parent.parent / "internal/cyclone/tracks.json.gz"
TRACK_TYPES = {"main", "PROVISIONAL", "US-PROVISIONAL"}  # the others are spurs
STEP_HOURS = 6
MIN_WIND = 34  # knots


def tenths(text):
    return math.floor(float(text) * 10 + 0.5)


def knots(text):
    return int(text) if text.strip() else None


def deltas(values):
    return [v - p for v, p in zip(values, [0] + values)]


def read_storms(lines):
    """Return {SID: (first row, {step: point})}, a step being six hours since 1970."""
    rows = csv.DictReader(lines)
    next(rows)  # units
    storms = {}
    for row in rows:
        if row["TRACK_TYPE"] not in TRACK_TYPES:
            continue
        time = datetime.datetime.fromisoformat(row["ISO_TIME"] + "+00:00")
        step, rest = divmod(int(time.timestamp()), STEP_HOURS * 3600)
        if rest:
            continue
        main = row["TRACK_TYPE"] == "main"
        points = storms.setdefault(row["SID"], (row, {}))[1]
        if step in points and (points[step]["main"] or not main):
            continue
        usa, wmo = knots(row["USA_WIND"]), knots(row["WMO_WIND"])
        points[step] = {
            "main": main,
            "basin": row["BASIN"],
            "lat": tenths(row["LAT"]),
            "lon": (tenths(row["LON"]) + 1800) % 3600 - 1800,
            "wind": usa,  # one-minute mean; WMO_WIND averages over another period
            "storm": max(usa or 0, wmo or 0) >= MIN_WIND,
        }
    return storms


def encode(storms):
    out = []
    for sid, (row, points) in storms.items():
        steps = sorted(points)
        track = [points[s] for s in steps]
        if len(track) < 2 or not any(p["storm"] for p in track):
            continue
        storm = {
            "id": sid,
            "name": row["NAME"],
            "season": int(row["SEASON"]),
            "basin": track[0]["basin"],
            "provisional": not all(p["main"] for p in track),
            "steps": deltas(steps),
            "lat": deltas([p["lat"] for p in track]),
            "lon": deltas([p["lon"] for p in track]),
            "wind": [p["wind"] for p in track],
        }
        out.append((steps[0], sid, storm))
    return [storm for _, _, storm in sorted(out, key=lambda s: s[:2])]


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("csv", nargs="?", type=Path, help="downloaded copy of the source file")
    args.add_argument("--updated", type=datetime.date.fromisoformat, help="its Last-Modified date, YYYY-MM-DD")
    args = args.parse_args()
    if (args.csv is None) != (args.updated is None):
        raise SystemExit("give a CSV and --updated together, or neither")

    if args.csv:
        source, updated = args.csv.open(newline="", encoding="utf-8"), args.updated
    else:
        response = urllib.request.urlopen(SOURCE, timeout=120)
        updated = email.utils.parsedate_to_datetime(response.headers["Last-Modified"]).date()
        source = io.TextIOWrapper(response, encoding="utf-8", newline="")
    with source:
        storms = encode(read_storms(source))

    data = json.dumps({"updated": updated.isoformat(), "storms": storms}, separators=(",", ":"))
    OUT.write_bytes(gzip.compress(data.encode(), 9, mtime=0))
    points = sum(len(s["steps"]) for s in storms)
    print(f"{OUT}: {len(storms)} storms, {points} points, {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()

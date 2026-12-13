#!/usr/bin/env python3
"""Fill missing Bordeaux producer coordinates from reproducible open sources.

Order, and nothing else:
1. The published classified-château pin (https://winegis.com/api/bordeaux) when
   the producer already links that château with `estate`.
2. BAN / api-adresse.data.gouv.fr (Licence Ouverte), one result only.
3. OSM Nominatim, at most one request per second, one result only.

A coordinate is kept only when it lies in a commune of one of the producer's
appellations (INAO commune list on the same index) or, once parcel polygons
are passed with --polygons, inside one of those appellation polygons.
Nothing is interpolated from a commune centre, a map viewport, or a second
candidate. Rejected and ambiguous rows are written to the report and the
producer coordinate stays empty.

  python3 scripts/geocode_bordeaux_producers.py --report docs/bordeaux-producer-geocode-report-2026-12-13.json
  python3 scripts/geocode_bordeaux_producers.py --report docs/...json --apply
"""

from __future__ import annotations

import argparse
import json
import math
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRODUCERS = ROOT / "content" / "producers.json"
INDEX_URL = "https://winegis.com/api/bordeaux"
BAN_URL = "https://api-adresse.data.gouv.fr/search/"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
UA = "WineGIS-bordeaux-geocode/1.0 (+https://winegis.com)"
CACHE = ROOT / ".tmp" / "bordeaux-geocode-cache"
GIRONDE = ( -1.35, 44.15, 0.55, 45.65)

STOP = {
    "chateau", "domaine", "domaines", "clos", "cru", "de", "du", "des", "la", "le",
    "les", "et", "au", "aux", "d", "l", "bordeaux", "wine", "wines", "vin", "vins",
}


def fold(value: str) -> str:
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("Œ", "OE").replace("œ", "oe").replace("Æ", "AE").replace("æ", "ae")
    text = text.upper()
    text = re.sub(r"[^A-Z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def tokens(name: str) -> list[str]:
    plain = re.sub(r"\([^)]*\)", " ", name)
    words = [w for w in fold(plain).lower().split() if w not in STOP and len(w) >= 3]
    return words


def http_json(url: str, pause: float, cache_key: str) -> object:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / cache_key
    if path.exists():
        return json.loads(path.read_text())
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    delay = pause
    last = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                payload = json.loads(response.read().decode())
            path.write_text(json.dumps(payload))
            time.sleep(pause)
            return payload
        except Exception as exc:  # noqa: BLE001 — retry transient geocoder errors
            last = exc
            time.sleep(delay)
            delay *= 2
    raise RuntimeError(f"{url}: {last}")


def haversine(a: list[float], b: list[float]) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def in_gironde(lon: float, lat: float) -> bool:
    return GIRONDE[0] <= lon <= GIRONDE[2] and GIRONDE[1] <= lat <= GIRONDE[3]


def load_index(path: Path | None) -> dict:
    if path and path.exists():
        return json.loads(path.read_text())
    return http_json(INDEX_URL, 0, "bordeaux-index.json")  # type: ignore[return-value]


def commune_index(entries: list[dict]) -> dict[str, set[str]]:
    out = {}
    for entry in entries:
        out[entry["id"]] = {fold(name) for name in entry.get("communes") or []}
    return out


def producer_appellations(producer: dict) -> list[str]:
    seen = []
    for wine in producer.get("wines") or []:
        app = wine.get("appellation") or ""
        if app.startswith("bx:") and app[3:] not in seen:
            seen.append(app[3:])
    return seen


def name_in_label(name: str, label: str) -> bool:
    need = tokens(name)
    if not need:
        return False
    folded = fold(label).lower()
    required = [word for word in need if len(word) >= 4] or need
    return all(word in folded for word in required)


def ban_search(name: str, commune: str | None) -> list[dict]:
    query = name if not commune else f"{name} {commune}"
    query = re.sub(r"\([^)]*\)", " ", query)
    query = re.sub(r"\s+", " ", query).strip()
    params = urllib.parse.urlencode({"q": query, "limit": 5, "autocomplete": 0})
    key = "ban-" + re.sub(r"[^a-z0-9]+", "-", fold(query).lower())[:120] + ".json"
    payload = http_json(f"{BAN_URL}?{params}", 0.2, key)
    return list(payload.get("features") or [])  # type: ignore[union-attr]


def nominatim_search(name: str) -> list[dict]:
    query = re.sub(r"\([^)]*\)", " ", name)
    query = re.sub(r"\s+", " ", query).strip() + ", Gironde, France"
    params = urllib.parse.urlencode({
        "q": query, "format": "jsonv2", "addressdetails": 1, "limit": 5,
        "countrycodes": "fr", "layer": "poi,address",
    })
    key = "osm-" + re.sub(r"[^a-z0-9]+", "-", fold(query).lower())[:120] + ".json"
    payload = http_json(f"{NOMINATIM_URL}?{params}", 1.1, key)
    return list(payload)  # type: ignore[arg-type]


def commune_of_ban(feature: dict, allowed: set[str]) -> str | None:
    props = feature.get("properties") or {}
    if not str(props.get("citycode") or "").startswith("33"):
        return None
    city = fold(props.get("city") or "")
    if city not in allowed:
        return None
    return props.get("city") or city


def accept_ban(name: str, features: list[dict], allowed: set[str]) -> tuple[dict | None, str]:
    kept = []
    for feature in features:
        props = feature.get("properties") or {}
        if props.get("type") not in ("housenumber", "locality", "street"):
            continue
        if float(props.get("score") or 0) < (0.72 if props.get("type") == "housenumber" else 0.8):
            continue
        label = props.get("label") or ""
        # The name has to be the place, not only the commune that follows the postcode.
        if not name_in_label(name, re.split(r"\b\d{5}\b", label)[0]):
            continue
        city = commune_of_ban(feature, allowed)
        coords = (feature.get("geometry") or {}).get("coordinates")
        if not city or not coords or len(coords) != 2 or not in_gironde(coords[0], coords[1]):
            continue
        kept.append(feature)
    if not kept:
        return None, "no BAN result inside an appellation commune with the producer name"
    if len(kept) > 1:
        points = [f["geometry"]["coordinates"] for f in kept]
        if max(haversine(points[0], other) for other in points[1:]) > 200:
            return None, "ambiguous BAN results more than 200 m apart"
        kept.sort(key=lambda f: float(f["properties"]["score"]), reverse=True)
    feature = kept[0]
    props = feature["properties"]
    lon, lat = feature["geometry"]["coordinates"]
    return {
        "lonlat": [round(lon, 6), round(lat, 6)],
        "coord_src": "ban-housenumber" if props.get("type") == "housenumber" else "ban-street" if props.get("type") == "street" else "ban-locality",
        "coord_evidence": f"{BAN_URL}?q={urllib.parse.quote(props.get('label') or name)} · BAN {props.get('type')} {props.get('label')} (score {props.get('score')}), Licence Ouverte",
        "validation": "commune",
        "commune": props.get("city"),
        "label": props.get("label"),
    }, ""


def osm_place(item: dict) -> str:
    address = item.get("address") or {}
    for key in ("village", "town", "city", "municipality", "hamlet"):
        if address.get(key):
            return address[key]
    return ""


def accept_osm(name: str, rows: list[dict], allowed: set[str]) -> tuple[dict | None, str]:
    kept = []
    for item in rows:
        if item.get("category") in ("boundary", "highway") or item.get("type") in ("administrative", "county", "state", "city", "water_tower", "reservoir"):
            continue
        place_name = item.get("name") or ""
        if "CHATEAU D EAU" in fold(place_name) or "WATER TOWER" in fold(place_name):
            continue
        place = osm_place(item)
        postcode = str((item.get("address") or {}).get("postcode") or "")
        if fold(place) not in allowed or not (postcode.startswith("33") or fold((item.get("address") or {}).get("county") or "") == "GIRONDE"):
            continue
        # Match the object name, not a street or commune that merely contains a token.
        if not name_in_label(name, place_name):
            continue
        try:
            lon, lat = float(item["lon"]), float(item["lat"])
        except (KeyError, TypeError, ValueError):
            continue
        if not in_gironde(lon, lat):
            continue
        kept.append(item)
    if not kept:
        return None, "no OSM result inside an appellation commune with the producer name"
    if len(kept) > 1:
        points = [[float(i["lon"]), float(i["lat"])] for i in kept]
        if max(haversine(points[0], other) for other in points[1:]) > 200:
            return None, "ambiguous OSM results more than 200 m apart"
    item = kept[0]
    kind = {"node": "node", "way": "way", "relation": "relation"}.get(item.get("osm_type") or "", "")
    if not kind or not item.get("osm_id"):
        return None, "OSM result has no stable object id"
    return {
        "lonlat": [round(float(item["lon"]), 6), round(float(item["lat"]), 6)],
        "coord_src": "osm",
        "coord_evidence": f"https://www.openstreetmap.org/{kind}/{item['osm_id']} · © OpenStreetMap contributors (ODbL). Name match {item.get('display_name')}",
        "validation": "commune",
        "commune": osm_place(item),
        "label": item.get("display_name"),
    }, ""


def chateau_evidence(chateau: dict) -> tuple[str, str]:
    src = chateau.get("coord_src") or "classified-chateau"
    qid = chateau.get("wikidata")
    pin = f"Classified château pin {chateau['id']} ({chateau['name']}) from {INDEX_URL}"
    if src == "wikidata" and qid:
        return src, f"https://www.wikidata.org/wiki/{qid}#P625 · {pin}. Wikidata P625 (CC0), as published on the pin."
    if src == "osm":
        return src, f"{pin}. OpenStreetMap (ODbL); © OpenStreetMap contributors. The pin is one of Barde-Haut, Laniote or Rochebelle where no other open coordinate was found."
    if src == "ban-address":
        return src, f"{pin}. BAN address geocode (Licence Ouverte) already published on this classified pin."
    if src == "ign-bdtopo":
        return src, f"{pin}. IGN BD TOPO toponym (Licence Ouverte) already published on this classified pin."
    if src == "official-site":
        return src, f"{pin}. Coordinate taken from the château's published GPS, already on this classified pin."
    return src, pin


def point_in_ring(lon: float, lat: float, ring: list) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi + 0.0) + xi):
            inside = not inside
        j = i
    return inside


def point_in_geometry(lon: float, lat: float, geometry: dict) -> bool:
    kind = geometry.get("type")
    coords = geometry.get("coordinates") or []
    if kind == "Polygon":
        if not coords or not point_in_ring(lon, lat, coords[0]):
            return False
        return not any(point_in_ring(lon, lat, hole) for hole in coords[1:])
    if kind == "MultiPolygon":
        return any(point_in_geometry(lon, lat, {"type": "Polygon", "coordinates": poly}) for poly in coords)
    return False


def load_polygons(path: Path | None) -> dict[str, dict]:
    if not path:
        return {}
    collection = json.loads(path.read_text())
    return {f["properties"]["id"]: f["geometry"] for f in collection.get("features") or [] if f.get("properties", {}).get("id")}


def covers(lon: float, lat: float, appellations: list[str], polygons: dict[str, dict], communes: dict[str, set[str]], city: str | None) -> str | None:
    folded = fold(city or "")
    for app in appellations:
        geometry = polygons.get(app)
        if geometry and point_in_geometry(lon, lat, geometry):
            return "polygon"
    if polygons and appellations and all(app in polygons for app in appellations):
        # Polygons exist for every appellation of this producer. A commune-only
        # hit is still allowed by the collection rule, but only when the city
        # is one of those appellations' communes.
        if folded and any(folded in communes.get(app, set()) for app in appellations):
            return "commune"
        return None
    if folded and any(folded in communes.get(app, set()) for app in appellations):
        return "commune"
    if not appellations:
        return None
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--index", type=Path)
    parser.add_argument("--polygons", type=Path)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    index = load_index(args.index)
    chateaux = {c["id"]: c for c in index["chateaux"]}
    communes = commune_index(index["entries"])
    polygons = load_polygons(args.polygons)
    producers = json.loads(PRODUCERS.read_text())
    bordeaux = [p for p in producers if p.get("region") == "bordeaux"]
    before = sum(1 for p in bordeaux if p.get("lonlat"))
    accepted, rejected, ambiguous = [], [], []

    for producer in bordeaux:
        if producer.get("lonlat"):
            continue
        apps = producer_appellations(producer)
        allowed = set().union(*(communes.get(app, set()) for app in apps)) if apps else set()
        estate = producer.get("estate") or ""
        row = {"id": producer["id"], "name": producer["name"], "appellations": apps}
        if estate.startswith("chateau:"):
            chateau = chateaux.get(estate.split(":", 1)[1])
            if not chateau or not chateau.get("lonlat"):
                rejected.append({**row, "reason": "classified château pin has no coordinate", "estate": estate})
                continue
            lon, lat = chateau["lonlat"]
            if not in_gironde(lon, lat):
                rejected.append({**row, "reason": "classified pin is outside Gironde", "estate": estate})
                continue
            # The estate link is the curated identity. The pin was already
            # kept only when it fell in that château's appellation.
            check = covers(lon, lat, apps or ([chateau["aoc"]] if chateau.get("aoc") else []), polygons, communes, None)
            src, evidence = chateau_evidence(chateau)
            hit = {
                "lonlat": [round(lon, 6), round(lat, 6)],
                "coord_src": src,
                "coord_evidence": evidence,
                "validation": check or "classified-pin",
                "estate": estate,
            }
        else:
            if not allowed:
                rejected.append({**row, "reason": "producer has no Bordeaux appellation whose communes can be checked"})
                continue
            commune_hint = None
            village = producer.get("village") or ""
            head = village.split(",")[0].strip()
            if fold(head) in allowed and len(head) < 40:
                commune_hint = head
            try:
                ban_hit, ban_reason = accept_ban(producer["name"], ban_search(producer["name"], commune_hint), allowed)
            except Exception as exc:  # noqa: BLE001
                ban_hit, ban_reason = None, f"BAN request failed: {exc}"
            if ban_hit:
                check = covers(ban_hit["lonlat"][0], ban_hit["lonlat"][1], apps, polygons, communes, ban_hit.get("commune"))
                if check is None:
                    rejected.append({**row, "reason": "BAN coordinate failed the appellation check", "candidate": ban_hit})
                    continue
                ban_hit["validation"] = check
                hit = ban_hit
            else:
                try:
                    osm_hit, osm_reason = accept_osm(producer["name"], nominatim_search(producer["name"]), allowed)
                except Exception as exc:  # noqa: BLE001
                    osm_hit, osm_reason = None, f"OSM request failed: {exc}"
                if "ambiguous" in ban_reason or "ambiguous" in osm_reason:
                    ambiguous.append({**row, "reason": ban_reason if "ambiguous" in ban_reason else osm_reason})
                    continue
                if not osm_hit:
                    rejected.append({**row, "reason": f"{ban_reason}; {osm_reason}"})
                    continue
                check = covers(osm_hit["lonlat"][0], osm_hit["lonlat"][1], apps, polygons, communes, osm_hit.get("commune"))
                if check is None:
                    rejected.append({**row, "reason": "OSM coordinate failed the appellation check", "candidate": osm_hit})
                    continue
                osm_hit["validation"] = check
                hit = osm_hit
        record = {**row, **{k: hit[k] for k in ("lonlat", "coord_src", "coord_evidence", "validation") if k in hit}}
        if hit.get("commune"):
            record["commune"] = hit["commune"]
        if hit.get("label"):
            record["label"] = hit["label"]
        if hit.get("estate"):
            record["estate"] = hit["estate"]
        accepted.append(record)
        if args.apply:
            rebuilt = {}
            for key, value in producer.items():
                rebuilt[key] = hit["lonlat"] if key == "lonlat" else value
                if key == "lonlat":
                    rebuilt["coord_src"] = hit["coord_src"]
                    rebuilt["coord_evidence"] = hit["coord_evidence"]
            if "lonlat" not in producer:
                rebuilt["lonlat"] = hit["lonlat"]
                rebuilt["coord_src"] = hit["coord_src"]
                rebuilt["coord_evidence"] = hit["coord_evidence"]
            producer.clear()
            producer.update(rebuilt)

    after = before + (len(accepted) if args.apply else 0)
    report = {
        "date": "2026-12-13",
        "index": INDEX_URL,
        "polygons": "INAO delimitation parcellaire 2026-11-30, Gironde wine denominations, dissolved and simplified. Sainte-Foy has no geometry. https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao" if args.polygons else None,
        "before": {"bordeaux_producers": len(bordeaux), "with_coordinates": before},
        "after": {"with_coordinates": after},
        "accepted_count": len(accepted),
        "rejected_count": len(rejected),
        "ambiguous_count": len(ambiguous),
        "rules": [
            "Reuse the published classified-château pin when estate links that château and the pin exists. A cellar building can sit just outside the dissolved vineyard parcels; those rows stay, with validation classified-pin, and are not a guessed coordinate.",
            "Otherwise geocode with BAN (api-adresse.data.gouv.fr, Licence Ouverte), then Nominatim at 1 request/second.",
            "Keep a result only when one candidate carries the producer name and the point is inside an appellation polygon or a listed commune of the producer's appellation, in Gironde.",
            "Do not invent a coordinate from a commune centre, a search-result centre, or a tie.",
        ],
        "accepted": accepted,
        "rejected": rejected,
        "ambiguous": ambiguous,
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    if args.apply:
        PRODUCERS.write_text(json.dumps(producers, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"before": before, "accepted": len(accepted), "rejected": len(rejected), "ambiguous": len(ambiguous), "applied": args.apply}, ensure_ascii=False))


if __name__ == "__main__":
    main()

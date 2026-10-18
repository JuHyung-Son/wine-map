# /// script
# requires-python = ">=3.10"
# dependencies = ["google-auth==2.38.0", "requests==2.32.3"]
# ///
"""Register WineGIS event parameters as GA4 custom dimensions and set data
retention to 14 months, through the GA Admin API (v1beta).

    uv run deploy/ga_setup.py --key /path/outside/repo/sa.json [--dry-run]

The service account must be added to the GA property with the Editor role
(GA > Admin > Property access management). The property is found from the
measurement id, so no property number is needed. Idempotent: dimensions that
already exist are skipped.
"""

import argparse
import pathlib
import sys

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account

MEASUREMENT_ID = "G-NME0XLZP09"
API = "https://analyticsadmin.googleapis.com/v1beta"
SCOPE = "https://www.googleapis.com/auth/analytics.edit"
REPO = pathlib.Path(__file__).resolve().parent.parent

# Event parameters sent by web/src (track(...) calls). search_term is a
# built-in GA dimension and is not registered.
DIMENSIONS = [
    ("climat_id", "밭(클리마) ID", "select_climat: 연 클리마"),
    ("feature_kind", "지도 요소 종류", "select_feature: chateau/bx/producer/lieudit 등"),
    ("feature_id", "지도 요소 ID", "select_feature: 연 요소의 id"),
    ("region", "산지", "region_change: 전환한 산지"),
    ("layer", "레이어", "layer_toggle: 켜고 끈 레이어"),
    ("enabled", "레이어 켜짐", "layer_toggle: true=켬, false=끔"),
    ("analysis", "분석 레이어", "analysis_layer: 경사/향"),
    ("story", "스토리", "story_open: 투어/역사"),
    ("label", "라벨 검색", "search: 라벨 해석으로 찾았는지"),
    ("step", "안내 종료 단계", "guide_close: 둘러보기 안내를 닫은 단계"),
    ("kind", "문의 종류", "contact_sent: 문의 종류"),
]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", required=True, help="service account JSON key (keep it outside the repo)")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    key = pathlib.Path(a.key).expanduser().resolve()
    if key.is_relative_to(REPO):
        sys.exit("refusing a key file inside the repository; move it outside")

    cred = service_account.Credentials.from_service_account_file(str(key), scopes=[SCOPE])
    cred.refresh(Request())
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {cred.token}"

    def call(method: str, path: str, **kw):
        r = s.request(method, f"{API}/{path}", timeout=30, **kw)
        if r.status_code >= 400:
            sys.exit(f"{method} {path}: {r.status_code} {r.text[:300]}")
        return r.json()

    def pages(path: str, field: str):
        token = None
        while True:
            body = call("GET", path, params={"pageSize": 200, **({"pageToken": token} if token else {})})
            yield from body.get(field, [])
            token = body.get("nextPageToken")
            if not token:
                return

    # find the property whose web stream carries our measurement id
    prop = None
    for acct in pages("accountSummaries", "accountSummaries"):
        for p in acct.get("propertySummaries", []):
            for st in pages(f"{p['property']}/dataStreams", "dataStreams"):
                if st.get("webStreamData", {}).get("measurementId") == MEASUREMENT_ID:
                    prop = p["property"]
    if not prop:
        sys.exit(f"no property visible to {cred.service_account_email} has stream {MEASUREMENT_ID}; "
                 "add the service account to the GA property as Editor")
    print(f"property: {prop}")

    have = {d["parameterName"] for d in pages(f"{prop}/customDimensions", "customDimensions")}
    for param, name, desc in DIMENSIONS:
        if param in have:
            print(f"  exists  {param}")
            continue
        print(f"  create  {param} ({name})")
        if not a.dry_run:
            call("POST", f"{prop}/customDimensions", json={
                "parameterName": param, "displayName": name, "description": desc, "scope": "EVENT"})

    ret = call("GET", f"{prop}/dataRetentionSettings")
    print(f"retention: {ret.get('eventDataRetention')} -> FOURTEEN_MONTHS")
    if not a.dry_run and ret.get("eventDataRetention") != "FOURTEEN_MONTHS":
        call("PATCH", f"{prop}/dataRetentionSettings", params={"updateMask": "eventDataRetention"},
             json={"eventDataRetention": "FOURTEEN_MONTHS"})
    print("dry run, nothing changed" if a.dry_run else "done")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

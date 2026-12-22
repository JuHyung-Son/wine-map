# /// script
# requires-python = ">=3.10"
# dependencies = ["google-auth==2.38.0", "requests==2.32.3"]
# ///
"""Configure WineGIS GA4 definitions, key events, audiences and collection settings.
Uses the GA Admin API v1alpha; run --dry-run before applying.

    uv run deploy/ga_setup.py --key /path/outside/repo/sa.json [--dry-run]

The service account must be added to the GA property with the Editor role
(GA > Admin > Property access management). The property is found from the
measurement id, so no property number is needed. Idempotent: dimensions that
already exist are skipped.
"""

import argparse
import json
import re
import pathlib
import sys

import requests
from google.auth.transport.requests import Request
from google.oauth2 import service_account

MEASUREMENT_ID = "G-NME0XLZP09"
API = "https://analyticsadmin.googleapis.com/v1alpha"
SCOPE = "https://www.googleapis.com/auth/analytics.edit"
REPO = pathlib.Path(__file__).resolve().parent.parent

# Controlled parameters sent by web/src. Raw search terms are not collected.
DIMENSIONS = [
    ("interaction_source", "조작 원인", "user initial shared_link saved_scene film 구분"),
    ("pin_count_bucket", "위치 표시 개수 구간", "0 1 2-5 6-20 21-50; 정확한 위치와 메모는 수집하지 않음"),
    ("link_format", "공유 링크 형식", "short 또는 legacy; 실제 식별자는 수집하지 않음"),
    ("media_type", "미디어 종류", "image 또는 video"),
    ("export_method", "내보내기 방식", "download 또는 share"),
    ("action", "기능 동작", "장면 save load, 위치 create update delete open, 미디어 generate export"),
    ("result", "동작 결과", "시작 생성 다운로드 요청 공유 반환 취소 실패 등을 구분"),
    ("guide_step", "안내 단계 ID", "순서 변경과 무관한 고정 단계 식별자"),
    ("selected_region", "선택된 산지", "산지 탐색 메뉴 상태이며 객체 소속과 다를 수 있음"),
    ("ui_language", "화면 언어", "ko 또는 en"),
    ("entry_point", "상세 진입 경로", "map search shared_link navigation"),
    ("measurement_version", "측정 버전", "이벤트 계약 버전"),
    ("search_type", "검색 유형", "name 또는 label"),
    ("section", "콘텐츠 섹션", "사용자가 연 콘텐츠 섹션"),
    ("error_code", "오류 코드", "원문 메시지 없는 분류 코드"),
    ("resource_type", "실패 자원 종류", "map 또는 source"),
    ("error_name", "오류 이름", "exception: TypeError 등 내장 오류 이름, other, none; 원문 메시지 없음"),
    ("script_group", "오류 스크립트 구분", "exception: app_bundle maplibre unknown empty; 파일명·URL 없음"),
    ("metric_name", "성능 지표", "web_vitals: LCP TTFB INP CLS FCP"),
    ("metric_rating", "성능 지표 등급", "web_vitals: good needs-improvement poor"),
    ("page_type", "페이지 유형", "web_vitals: map shared_map embed info"),
    ("region_id", "최초 산지", "map_perf: 지도를 처음 열 때의 산지"),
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
    ap.add_argument("--evidence", type=pathlib.Path, help="Write settings before/after (no credentials)")
    a = ap.parse_args()

    key = pathlib.Path(a.key).expanduser().resolve()
    if key.is_relative_to(REPO):
        sys.exit("refusing a key file inside the repository; move it outside")

    cred = service_account.Credentials.from_service_account_file(str(key), scopes=[SCOPE])
    cred.refresh(Request())
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {cred.token}"

    evidence = []

    def call(method: str, path: str, **kw):
        r = s.request(method, f"{API}/{path}", timeout=30, **kw)
        if r.status_code >= 400:
            sys.exit(f"{method} {path}: {r.status_code} {r.text[:300]}")
        data = r.json()
        evidence.append({"method": method, "path": path, "status": r.status_code, "data": data})
        if a.evidence:
            a.evidence.parent.mkdir(parents=True, exist_ok=True)
            a.evidence.write_text(json.dumps(evidence, ensure_ascii=False, indent=2))
        return data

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
    stream = None
    for acct in pages("accountSummaries", "accountSummaries"):
        for p in acct.get("propertySummaries", []):
            for st in pages(f"{p['property']}/dataStreams", "dataStreams"):
                if st.get("webStreamData", {}).get("measurementId") == MEASUREMENT_ID:
                    prop = p["property"]
                    stream = st["name"]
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
    def ensure(collection, key, desired):
        existing = {x[key]: x for x in pages(collection, collection.split("/")[-1])}
        for body in desired:
            old = existing.get(body[key])
            if old:
                if any(old.get(k) != v for k,v in body.items()):
                    sys.exit(f"conflict: {collection} {body[key]} differs; inspect before changing")
                print(f"  exists {collection.split('/')[-1]} {body[key]}")
                continue
            print(f"  create {collection.split('/')[-1]} {body[key]}")
            if not a.dry_run:
                created = call("POST", collection, json=body)
                verified = call("GET", created["name"])
                assert all(verified.get(k) == v for k,v in body.items()), body[key]

    ensure(f"{prop}/customMetrics", "parameterName", [
        {"parameterName": key, "displayName": name, "description": desc, "scope": "EVENT", "measurementUnit": unit}
        for key,name,desc,unit in [
            ("result_count", "검색 결과 수", "search_results 이벤트로 필터하여 평균을 계산", "STANDARD"),
            ("result_position", "선택 결과 순위", "search_result_select의 1부터 시작하는 순위", "STANDARD"),
            ("metric_value_ms", "성능 지표 값", "web_vitals: metric_name으로 필터. CLS는 밀리초가 아니라 점수 x 1000", "MILLISECONDS"),
            ("map_first_load_ms", "지도 첫 load 시간", "map_perf: 페이지 이동 시작부터 첫 load까지", "MILLISECONDS"),
            ("map_first_idle_ms", "지도 첫 idle 시간", "map_perf: 페이지 이동 시작부터 첫 idle까지", "MILLISECONDS"),
        ]
    ])
    ensure(f"{stream}/eventCreateRules", "destinationEvent", [{
        "destinationEvent": "detail_open", "sourceCopyParameters": True,
        "eventConditions": [{"field": "event_name", "comparisonType": "REGULAR_EXPRESSION", "value": "^(select_climat|select_feature)$"}],
    }])
    ensure(f"{prop}/keyEvents", "eventName", [
        {"eventName": name, "countingMethod": count} for name,count in [("detail_open", "ONCE_PER_SESSION"), ("contact_sent", "ONCE_PER_EVENT")]
    ])
    audiences = []
    for name,events in [("WineGIS 검색 사용자", ["search_results", "search"]), ("WineGIS 상세 탐색 사용자", ["select_climat", "select_feature"]), ("WineGIS 콘텐츠 탐색 사용자", ["story_open", "content_section_open"])]:
        audiences.append({"displayName": name, "description": "최근 30일 해당 행동 사용자. 광고 연동 없음.", "membershipDurationDays": 30,
            "filterClauses": [{"clauseType": "INCLUDE", "simpleFilter": {"scope": "AUDIENCE_FILTER_SCOPE_ACROSS_ALL_SESSIONS", "filterExpression": {"andGroup": {"filterExpressions": [{"orGroup": {"filterExpressions": [{"eventFilter": {"eventName": event}} for event in events]}}]}}}}]})
    ensure(f"{prop}/audiences", "displayName", audiences)
    # Language/share replaceState is not a new page; autocomplete is not URL search.
    settings = {
        "enhancedMeasurementSettings": {"pageChangesEnabled": False, "siteSearchEnabled": False, "formInteractionsEnabled": False},
        "dataRedactionSettings": {"emailRedactionEnabled": True, "queryParameterRedactionEnabled": True,
            "queryParameterKeys": ["email", "reply", "message", "token", "access_token", "q", "search", "search_term"]},
    }
    for resource, desired in settings.items():
        path = f"{stream}/{resource}"
        old = call("GET", path)
        if resource == "dataRedactionSettings":
            desired["queryParameterKeys"] = sorted(set(old.get("queryParameterKeys", [])) | set(desired["queryParameterKeys"]))
        changes = {k:v for k,v in desired.items() if old.get(k, False) != v}
        print(f"  {resource}: {json.dumps(changes)}")
        if changes and not a.dry_run:
            mask = ",".join(re.sub(r"(?<!^)(?=[A-Z])", "_", k).lower() for k in changes)
            call("PATCH", path, params={"updateMask": mask}, json=changes)
            verified = call("GET", path)
            assert all(verified.get(k, False) == v for k,v in changes.items()), path
    print("dry run, nothing changed" if a.dry_run else "done")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

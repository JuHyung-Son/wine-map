# WineGIS GA 측정 계약과 운영 절차

기준일: 2026-10-19 (Asia/Seoul). GA 작업의 커밋·master 머지는 승인됨. push·운영 배포는 승인 범위 밖.
속성: `559437537`, 스트림: `16150751790`, 측정 ID: `G-NME0XLZP09`.

## 목표와 해석

- 상세 탐색 세션 비율: `detail_open` 발생 세션 / 전체 세션. 상세 **열기**이지 읽기 완료가 아니다.
- 검색 퍼널: `search_results` → `search_result_select` → `detail_open`. 닫힌 퍼널, 기기별 비교. 순서·세션 정의를 바꾸면 같은 지표로 비교하지 않는다.
- 재방문: 신규/재방문 및 첫 방문 코호트 D1/D7. 로그인 없는 쿠키 기반이므로 사람 수·기기간 동일인을 정확히 나타내지 않는다.
- 수집 시작이 2026-10-18이므로 초기 표본은 매우 작다. GA 키 이벤트·잠재고객·맞춤 정의는 새 설정 이후의 데이터로 검증한다.
- 코드 배포 전 v2 이벤트가 없는 것은 수집 실패로 단정하지 않는다. 과거 `search`는 검색 결과 선택이었다. 의미를 변경하지 않았다.

## 이벤트 계약 v2

모든 커스텀 이벤트에 `ui_language`, `measurement_version=2`, 가능한 경우 `selected_region`을 전송한다.
`selected_region`은 탐색 메뉴 상태이며 `region`은 데이터로 확인한 객체 소속이다. 미확인 소속은 `unknown`; 카메라 위치로 추정하지 않는다.

| 이벤트 | 발생 시점 | 주요 파라미터 |
|---|---|---|
| search_results | 자동완성 응답 후 800ms 안정화 또는 결과 선택 직전, 응답당 1회 | result_count(0 포함), search_type(name/label) |
| search | 결과 선택, 기존 의미 유지 | label |
| search_result_select | 유효한 결과 선택 | result_count, result_position(1부터), search_type, feature_kind |
| select_climat | 클리마 선택 상태 변경 | climat_id, region, entry_point |
| select_feature | 기타 지도 요소 선택 상태 변경 | feature_kind, feature_id, region, entry_point |
| detail_open | GA에서 위 두 선택 이벤트로 파생; 코드에서는 전송하지 않음 | 원본 파라미터 복사 |
| content_section_open | 투어/역사 열기, 등급·출처·연관 리외디 접힌 섹션 펼치기 | section |
| contact_sent | 문의 API 성공 응답 후 | kind |
| contact_error | 문의 API 실패 | kind, error_code=submission_failed |
| map_load_error | 지도 자원 오류, map/source별 페이지당 최초 1회 | error_code, resource_type |
| exception | 처리되지 않은 오류/Promise 실패, 페이지당 최대 10회 | error_code만 |
| region_change, terrain_3d, analysis_layer, story_open, profile_draw, layer_toggle, guide_close | 기존 기능 상태 전환 | 기존 파라미터 유지 |

`entry_point`: map / search / shared_link / navigation(패널·목록 등 기타 탐색).
같은 클리마를 열린 상태에서 다시 선택하는 것은 추가 상세 열기로 세지 않는다.
와인·일부 포도밭 객체는 비동기 상세의 소속이 아직 없으므로 `unknown`으로 남긴다. 전체 객체 소속 완결성을 주장하지 않는다.
`content_section_open`은 모든 화면 내 섹션 노출량이나 읽기 시간을 측정하지 않는다.

## 개인정보·수집 품질

- 검색어 원문, 오류 메시지 원문, 문의 내용·이메일은 전송하지 않는다. 파라미터 허용 목록으로 제한한다.
- 페이지 URL은 허용된 UTM·lang만, referrer는 origin만 보낸다. 공유 카메라·임의 쿼리·fragment는 제거한다.
- UTM에 개인정보를 넣지 않는다. 코드 문자열 제한은 개인정보 검토를 대체하지 않는다.
- 광고 개인화 및 Google signals는 코드에서 비활성화 유지. 광고 서비스 연동·User-ID·Measurement Protocol 비밀키는 만들지 않는다.
- 향상된 측정의 history page view, URL search, 자동 폼 측정을 끈다. 언어 변경·공유 상태 갱신을 페이지뷰로 중복 집계하지 않으며 문의 성공은 자체 이벤트로 확인한다.
- GA 이메일/URL 쿼리 redaction 활성화. 기존 맞춤 정의는 삭제하지 않는다.
- 로컬 호스트는 GA 비활성화. 회귀 테스트는 운영 hostname을 로컬 서버로 프록시하고 Google 전송을 차단한다.

## GA 설정

- 기존 11개 + 신규 8개 이벤트 측정기준: selected_region, ui_language, entry_point, measurement_version, search_type, section, error_code, resource_type.
- 측정항목: result_count, result_position. 평균 결과 수는 반드시 search_results로 필터한다(선택 이벤트에도 result_count가 있어 전체 평균은 왜곡됨).
- 핵심 이벤트: detail_open(세션당 1회), contact_sent(이벤트당 1회). 임의 금전 가치는 설정하지 않는다.
- 30일 잠재고객: 검색 사용자, 상세 탐색 사용자, 콘텐츠 탐색 사용자. 새 가입 사용자부터 축적되며 과거 행동 비교는 보고서 세그먼트를 사용한다.
- 고유값이 많은 feature_id/climat_id는 기존 정의를 유지하되 기본 보고서 분류 축으로 남용하지 않는다. 상세 분석은 BigQuery로 한다.
- Internal Traffic 기존 필터와 새 WineGIS Developer Traffic 필터는 테스트 상태. IP를 추측하거나 검증 없이 실제 데이터 제외를 활성화하지 않는다.

## 보고서 실행

```sh
uv run deploy/ga_setup.py --key <저장소밖_키경로> --dry-run --evidence .tmp/ga/setup-plan.json
# GA 설정 변경 승인 범위에서만 --dry-run 없이 실행
uv run deploy/ga_reports.py --key <저장소밖_키경로> --out .tmp/ga/reports
```

보고서 팩: 이벤트, 산지/콘텐츠, 유입/기기, 신규/재방문, 검색/상세 행동 비교, 검색 순차 퍼널, 재방문 코호트.
Data API의 실제 응답(JSON 및 표 CSV)을 저장한다. 이 파일은 GA 화면의 탐색 보고서와 별도의 재현 가능한 조회 결과다.
GA에는 `WineGIS 제품 분석`을 저장했다: 검색 퍼널 / 재방문 코호트 / 산지와 콘텐츠 / 유입과 기기별 탐색.
주소: https://analytics.google.com/analytics/web/#/analysis/a87765338p559437537/edit/5Ec3CAMnRMWEjtqOgyw1nQ
공유 권한은 확대하지 않았다. Looker Studio는 별도 도입하지 않고 기존 GA 탐색과 Data API를 사용한다.
Data API 유입 보고서는 detail_open과 contact_sent의 세션 주요 이벤트 비율을 별도 열로 조회한다.
GA 화면 유입 탭의 세션 주요 이벤트 비율은 모든 지정 핵심 이벤트(detail_open/contact_sent)를 포함한다. 순수 상세 탐색률과 혼동하지 않는다.
산지와 콘텐츠 탭은 select_climat/select_feature/story_open/content_section_open만 포함한다. 기존 데이터의 (not set)은 신규 계측으로 소급 채워지지 않는다.
기본 28일~어제. 데이터 기간과 설정 적용 시점을 구분한다. 빈 퍼널을 성공률 0%로 단정하지 않는다.
원시 보고서는 `.tmp`에만 두고 커밋하지 않는다. 예약 작업은 별도 승인 없이 만들지 않는다.

## 실제 적용 상태 (2026-10-19)

- Admin API 설정은 적용 후 GET 및 재실행 dry-run으로 변경 없음 확인.
- Search Console winegis.com 도메인 ↔ WineGIS 스트림 연결 생성 확인.
- BigQuery 연결 생성 및 재조회 확인. 데이터셋 목록은 아직 비어 있어 실제 적재는 미검증.
- GA 제품 분석 4개 탭은 새로고침 후 이름·조건·데이터 재조회로 저장 확인.
- 일일 사용자 수 이상 / 일일 핵심 이벤트 이상 맞춤 인사이트 2개 생성.
- 사용자 승인에 따라 두 규칙 모두 이메일 알림 ON. 수신 주소는 `sonju0427@gmail.com`이며 GA 화면에서도 인사이트를 볼 수 있다.
- 최초 혼합 작업 트리 검증: 웹 build + Vitest 70개, 보고서 Python 테스트 3개 통과. 브라우저 계측 테스트 ko/en 통과.
- master 기준 GA 분리본: 웹 build, Vitest 53개 통과·1개 기존 skip, 보고서 Python 테스트 3개 통과. 분리본 로컬 서버에서 브라우저 계측 테스트 ko/en 통과(GA·문의 외부 전송 차단).
- Data API 보고서 7종 HTTP 200 확인. 새 검색 이벤트 퍼널의 실사용 데이터는 배포 후 수집 대기.
- 기존 미커밋 산지·콘텐츠 작업과 다른 기능 커밋은 제외하고 master 기준 별도 작업 트리에 GA 변경만 분리. 운영 코드 배포는 수행하지 않음.
- 내부 IP를 지정하지 않았으므로 Internal Traffic 필터의 실제 매칭은 미검증. Developer Traffic도 테스트 상태이며 영구 제외 아님.

## UTM 규칙

- 소문자 ASCII, 숫자, `_`/`-`만. 이름·이메일·자유 입력 금지.
- source: threads / instagram / newsletter / wine_community
- medium: social / email / referral
- campaign: 목적_yyyymm (예: region_guide_202610)
- content: 배치·소재 구분 (예: profile / post_01)
- 내부 링크에는 UTM을 붙이지 않는다. 유입 귀속이 오염된다.
- 예: `https://winegis.com/?utm_source=threads&utm_medium=social&utm_campaign=region_guide_202610&utm_content=post_01`

## BigQuery

대상 `wineceller-490713` (`687697354595`), 서울 `asia-northeast3`, 일일 내보내기만 활성화.
스트리밍/광고 식별자 내보내기는 비활성화. 연결 직후 첫 테이블이 없는 것은 정상일 수 있다; 첫 일일 export 이후 실제 적재를 확인해야 한다.
현재 프로젝트는 결제 계정이 연결되지 않은 무료 샌드박스다. 결제 계정을 새로 연결하지 않았다.
월 5만원 이내 요청에 대해 유료 기능을 켜지 않았으며, 유료 전환 시 예산·알림·쿼리 제한을 별도 설정해야 한다.
샌드박스는 60일 자동 만료 및 저장/쿼리 한도가 있으므로 장기 원시 데이터 보관을 보장하지 않는다. GA의 14개월 보관과 다르다.

## 검증·복구

- `web/src/analytics.test.ts`: 개인정보 허용 목록, URL 정제, 운영 1회 초기화, 로컬 비활성화, 오류 상한.
- `web/scripts/analytics.mjs`: 한국어 데스크톱/영어 모바일 검색·빈 결과·진입 문맥·문의 성공/실패. Google·문의 외부 쓰기 차단.
- GA 설정 스크립트는 새 리소스를 GET으로 검증하고 재실행 시 중복 생성하지 않는다. 기존 설정 충돌은 자동 덮어쓰지 않는다.
- 설정 전/적용/검증 증거: `.tmp/ga/setup-plan.json`, `setup-applied.json`, `setup-verified.json`.
- 복구가 필요하면 해당 증거의 resource name으로 새 항목만 대상으로 한다. 기존 데이터·정의·잠재고객은 일괄 삭제하지 않는다.
- 비가역 필터 활성화·기존 데이터 삭제·유료 전환은 이번 작업에서 수행하지 않는다.

## 공식 근거

- https://developers.google.com/analytics/devguides/config/admin/v1/rest
- https://developers.google.com/analytics/devguides/reporting/data/v1/funnels
- https://support.google.com/analytics/answer/13128484
- https://support.google.com/analytics/answer/13296662
- https://support.google.com/analytics/answer/9823238
- https://docs.cloud.google.com/bigquery/docs/sandbox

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
| map_load_error | 지도 자원 오류, map/source별 페이지당 최초 1회. 같은 출처 타일(`/tiles/*`, `/ign/maps/*`)은 서버·네트워크 오류를 재시도한 뒤에도 실패한 경우만 보낸다. | error_code, resource_type |
| exception | 처리되지 않은 오류/Promise 실패, 페이지당 최대 10회. 브라우저의 무해한 ResizeObserver 알림(`resize_observer`)은 전송하지 않고 10회 상한에도 세지 않는다. WebGL2 미지원·컨텍스트 손실은 MapView가 잡아 같은 이벤트로 보내고 대체 UI를 보여 준다. | error_code, error_name, script_group. error_code 허용 값: webgl2_unavailable, extension, script_error, chunk_load, resize_observer, maplibre_uncaught, uncaught_error, unhandled_rejection. error_name 허용 값: TypeError, ReferenceError, RangeError, SyntaxError, EvalError, URIError, DOMException, AggregateError, Error, other(내장이 아닌 이름), none(이름 없음). script_group 허용 값: app_bundle(같은 출처 스크립트), maplibre, unknown(다른 출처), empty(브라우저가 파일을 알려주지 않음). MapView가 보내는 webgl2_unavailable에는 error_name·script_group이 없다. 원문 메시지·파일명·스택은 전송하지 않는다. |
| webgl_fallback | WebGL 대체 화면에서 '브라우저에서 열기' 또는 '링크 복사' 클릭 | action=open/copy, result=requested(열기 요청; 외부 브라우저가 실제로 열렸는지는 알 수 없음)/success/error(복사 결과). URL은 전송하지 않는다. |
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

## 미디어·장면·가이드 계측 추가 (2026-10-19, 코드 로컬)

| 이벤트 | 발생 시점 | 파라미터 |
|---|---|---|
| media_open | 이미지 내보내기 또는 촬영 편집기 열기 | media_type=image/video |
| media_export | 저장 시도, 파일 생성, 다운로드 요청, 공유 반환·취소·실패 | media_type, action=generate/export, export_method=download/share, result, 오류 시 error_code |
| scene_action | 로컬 장면 저장, 저장 장면 열기 요청, 링크 복사 | action=save/load/share, result, 오류 시 error_code |
| guide_step | 둘러보기 단계 진입 | guide_step(고정 ID), 기존 step/steps |
| guide_close | 둘러보기 종료(기존 이벤트 보강) | guide_step, result=completed/dismissed, 기존 step/steps |

- `result`: start(시도), generated(파일 생성), download_requested(브라우저 다운로드 요청), share_resolved(파일 공유 API 반환), cancelled(취소), error(실패). 장면은 success/requested/error, 가이드 종료는 completed/dismissed.
- generated는 저장 완료가 아니고, download_requested는 디스크 저장 완료가 아니다. share_resolved는 사진 앱 저장을 보장하지 않는다. 공유 취소는 오류와 별도로 집계한다.
- 모바일 이미지 파일 준비는 영역 변경마다 실행되므로 generated를 보내지 않는다. 사용자 공유 시도부터 계측한다. 모바일 영상 생성은 action=generate, 이후 공유는 action=export로 구분한다. 전체 이벤트 수를 생성 횟수로 사용하지 않는다.
- 장면 load는 적용 요청이며 지도 자원 로딩 성공을 뜻하지 않는다. 링크 자동 복사 실패 후 수동 복사 안내는 성공으로 집계하지 않는다.
- 새 이벤트에도 기존 selected_region/ui_language/measurement_version=2를 재사용한다. selected_region은 카메라 위치로 추정하지 않는다.
- guide_step: welcome/search/regions/details/layers/terrain/image/scenes/video/help. 순서 변경에 영향받지 않도록 고정 ID를 사용한다. 숫자 step의 과거·현재 순서는 직접 비교하지 않는다. 기존에 안내를 본 사람에게 강제로 다시 표시하지 않는다.
- 새 맞춤 측정기준은 media_type/export_method/action/result/guide_step 5개만 필요하다. 사용자 속성·키 이벤트·잠재고객·광고 설정은 추가하지 않는다.
- 장면명·폴더명·파일명·공유 URL·좌표·실제 미디어·오류 원문은 전송하지 않는다. 새 범주 파라미터는 코드의 고정 값만 허용한다. 개인정보 안내도 함께 갱신한다.
- 코드 배포 전이므로 실사용 수집은 아직 검증하지 않았다. GA 정의 등록 결과와 로컬 검사 결과는 별도 기록한다.

### 이번 작업에서 확인한 상태
- GA Admin API 읽기 전용 dry-run에서 기존 설정 변경 없음과 새 정의 5개만 필요함을 확인했다.
- 운영 속성 `559437537`에 media_type/export_method/action/result/guide_step 이벤트 범위 정의 5개를 생성하고 각각 GET으로 이름·범위를 검증했다. 새 정의 외 보관 기간·키 이벤트·잠재고객·광고/필터 설정은 변경하지 않았다.
- `deploy/ga_setup.py`의 DIMENSIONS에도 같은 5개를 추가하여 이후 재실행 시 중복 생성하지 않도록 했다.
- 별도 master 기반 검증본에서 웹 build/tsc와 단위 테스트 118개 통과. 실제 PNG/MP4 생성·생성 취소/실패·장면 저장/불러오기·클립보드 실패·개인정보 미전송을 PC 브라우저에서 assert했다. Google 요청은 로컬 프록시 검사에서 차단했다.
- 코드 커밋·push·운영 배포는 아직 하지 않았으므로 새 이벤트의 실사용 수집은 미확인이다. 모바일 공유 반환은 실제 OS 사진 앱 저장과 구분한다.
- 모바일(영어)도 실제 MP4 생성과 파일 공유 API 성공/취소/실패, 장면 처리, 가이드 단계 이벤트 검사 통과. 실제 OS 사진 앱은 조작하지 않고 공유 API를 모의했으며, 파일 생성·렌더링은 실제 실행했다.
- 기존 `analytics.mjs` 검색·빈 결과·상세 진입·문의 성공/실패 검사도 한영 통과. 문의·Google 요청은 외부로 전송하지 않았다.
- `guide_step`은 단계 표시이지 읽기 완료가 아니며, guide_close의 completed는 마지막 단계에서 종료했음을 뜻한다(Esc 종료 포함).
- 오류 코드는 map_capture_failed/image_encode_failed/video_capture_failed/map_load_failed/video_encode_failed/download_failed/share_failed/storage_failed/clipboard_failed로 분류하며 원문은 보내지 않는다.

### 2026-10-20 master 반영
- 사용자 승인에 따라 사진·장면·영상 가이드와 신규 GA 계측을 하나의 master 커밋으로 반영한다.
- 기존 미국 콘텐츠·위치·지도 작업과 출처 표시 변경은 포함하지 않는다. 공유 번역 파일에서도 이번 가이드·개인정보 문구만 선별한다.
- 운영 GA 정의 5개는 이미 등록된 상태이며, 이번 요청은 코드 master 반영까지만이다. push·운영 코드 배포 및 실사용 수신 확인은 수행하지 않는다.


### 2026-12-01 exception 코드 세분과 WebGL2 대체 UI
- `exception`의 `error_code`를 허용 목록으로 분류한다: `webgl2_unavailable`, `extension`, `script_error`, `chunk_load`, `resize_observer`, `maplibre_uncaught`, `uncaught_error`, `unhandled_rejection`. 오류 메시지 원문·검색어·이메일은 보내지 않는다. `measurement_version`은 3을 유지한다.
- MapLibre 6는 WebGL2가 필요하다. 생성 전 지원을 확인하고, 생성 실패와 `webglcontextlost`는 앱을 무너뜨리지 않으며 `webgl2_unavailable`을 전송한 뒤 Chrome 또는 Safari에서 열라는 안내를 보여 준다.

### 2026-12-04 이슈 #3: 투어·역사 진입점과 섹션 계측 보완
- 투어·역사 칩을 모바일의 「지역 탐색」 버튼 옆, 데스크톱의 산지 줄 앞으로 옮겼다. 산지 줄의 가로 스크롤이나 지역 시트 안에 두지 않는다. 부르고뉴 클리마·마을 상세 패널 위쪽에도 같은 진입점(「이어서 보기」)을 둔다.
- `story_open`에 `entry_point`를 추가한다: `region_chip`(칩) / `detail_panel`(상세 패널). `content_section_open(section=tour|history)`는 기존대로 같이 나가며 `entry_point`는 붙이지 않는다.
- `content_section_open.section` 값을 늘렸다: `lieu_sources`(상파뉴 리외디 자료와 출처), `priorat_sources`, `origin_legal_text`, `origin_sources`, `region_terrain_note`, `italy_units`, `italy_sources`, `italy_terms`. 기존 값(`tour`, `history`, `classification`, `related_places`, `sources`)의 의미는 그대로다.
- 해석 주의: 새 값은 이 변경 이전에는 측정되지 않았으므로 이전 기간의 0은 "열리지 않음"이 아니라 "측정 안 됨"이다. 이슈 #3의 기준(상세 세션 대비 섹션 5.3%, 스토리 2.6%)과 비교할 때는 `tour`·`history`(스토리와 중복)를 빼고, 기존 값 네 가지(tour, history, classification, related_places)와 신규 값을 따로 본다.
- 모바일 상세 시트 높이는 45vh에서 56vh로 올렸다(`--sheet-h`, `SHEET_RATIO`). 상파뉴 「등급과 지도 읽기」는 마을 목록 위로, 론 「연관 리외디」는 AOC 구역 바로 아래로 옮겼다. 모바일 「저장·지도 도구」(`place-tools`)는 콘텐츠 섹션이 아니므로 계측하지 않는다.

### 2026-12-04 인앱 브라우저 WebGL 대응과 exception 세분 (#4)
- WebGL2 프로브는 페이지당 한 번만 하고, 프로브용 컨텍스트는 `WEBGL_lose_context`로 즉시 해제한다(App·MapView가 같은 결과를 쓴다).
- 첫 방문 안내(코치)는 지도 `load` 이후에만 뜬다. WebGL 대체 UI이거나 지도가 로드되지 않으면 뜨지 않고, 본 것으로 기록하지 않아 이후 방문에 다시 뜬다.
- 대체 UI의 '브라우저에서 열기'는 Instagram·Facebook·Messenger·Threads·TikTok·LINE·KakaoTalk·NAVER 앱 안에서만 외부 브라우저로 넘긴다. Android는 Chrome intent(`intent://…#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=…;end`), iOS는 `x-safari-https://`. 1.5초 뒤에도 화면이 그대로 보이면 링크 복사 안내를 띄운다. 일반 브라우저에서는 기존처럼 새 탭 링크다. User-Agent로 앱을 판별하며 값은 GA로 보내지 않는다.
- `exception`에 `error_name`, `script_group`을 추가했다. 둘 다 고정 허용 목록 값만 전송하고 원문 메시지·파일명·스택·URL은 보내지 않는다. `measurement_version`은 3을 유지한다.
- 새 파라미터 `error_name`, `script_group`은 GA 맞춤 측정기준 등록 전까지 보고서에서 볼 수 없다. 등록은 `deploy/ga_setup.py`(`--dry-run` 먼저)로 하며 승인 후 한다. 코드 변경만으로 GA 설정은 바뀌지 않는다.
- `webgl_fallback`은 기존 맞춤 측정기준 `action`·`result`를 쓴다. `action` 허용 값에 `copy`를 추가했다.

### 2026-12-06 map_load_error 재시도와 ResizeObserver 알림 제외
- 최근 28일(11/8~12/6) `exception` 70건(`uncaught_error` 63, `webgl2_unavailable` 6, `resize_observer` 1)과 `map_load_error` 14건(`source` 13, `map` 1)을 분해했다. `uncaught_error` 63건은 모두 12/2 이전이며 WebGL2 대체 UI·인앱 브라우저 대응(#4) 이후 0건이다.
- MapLibre는 실패한 타일을 다시 요청하지 않는다. 프랑스 IGN 소스만 `ignretry://` 프로토콜로 재시도했고, 나머지 같은 출처 타일 소스는 한 번의 502·네트워크 끊김에도 `map_load_error`를 내고 빈 타일로 남았다. `compose()`가 같은 출처 타일 템플릿을 모두 재시도 프로토콜로 보낸다.
- 같은 출처 타일은 네트워크 오류와 408/429/500/502/503/504만 재시도한다. 400/404는 범위 밖·빈 타일의 정상 응답이라 재시도하지 않고, 404는 지금처럼 지도 오류가 아니다. 프랑스 IGN 상류 타일의 재시도 기준은 그대로다.
- 이 변경 뒤 `map_load_error`는 재시도 4회를 넘겨 실패한 경우만 뜻하므로 이전 14건과 단순 비교하지 않는다. 소스 ID·HTTP 상태는 GA에 보내지 않는다(새 측정기준 등록이 필요하다).
- `resize_observer`로 분류되던 알림은 `exception`으로 보내지 않는다. 분류 코드는 허용 목록에 남아 있다.

### 2026-12-06 이슈 #3: 접힌 섹션 미리보기와 더 보기
- 상세 패널의 접힌 섹션(`classification`, `related_places`, `sources`, `lieu_sources`, `priorat_sources`, `origin_legal_text`, `origin_sources`, `region_terrain_note`)은 닫힌 채 두 줄 미리보기와 「더 보기」 안내를 보여 준다. 자동으로 펼치지 않는다.
- `content_section_open`은 사용자가 섹션을 펼칠 때만 기존과 같이 전송되며, 미리보기 노출이나 닫기는 보내지 않는다. `section` 값의 의미는 2026-12-04 정의와 같다.
- 부르고뉴 상세 패널의 「이어서 보기」에 안내 문장만 추가했다. `story_open`과 `entry_point`(region_chip / detail_panel)의 의미는 그대로다.
- 이탈리아 가이드 페이지의 `italy_units`·`italy_sources`·`italy_terms` 접기 UI는 이 변경에 포함하지 않는다.

### 2026-12-13 홈 릴스 바로가기 (제거됨, 과거 이벤트)
- 기존 `reels_shortcut_click`의 `region`은 이동한 산지 id(`rhone`, `languedoc`, `bordeaux`, `burgundy`)다. 바로가기 제거 후에는 이 이벤트를 보내지 않는다.

### 2026-12-14 산지 방문 의사 (코드만, GA 설정 변경 없음)

산지 정보 패널의 「이 산지 방문하기」를 누르면 `visit_intent_click`을 보낸다. 예약·광고·제휴 링크는 없고, 패널 안에서 여행 안내가 아직 없다는 문구를 보여 준 뒤 기존 문의 폼을 `kind=visit`과 산지 id로 연다. 문의는 사용자가 보내기 전까지 전송되지 않는다.

| 파라미터 | 값 | 비고 |
|---|---|---|
| region | 산지 id (`bordeaux` 등) | 기존 맞춤 측정기준 |
| region_name | 영어 카탈로그 이름 (`Bordeaux`, `Rhône`) | 새 측정기준으로 등록하지 않음 |
| country | `france` / `italy` / `spain` / `united_states` | 새 측정기준으로 등록하지 않음. 방문자의 위치가 아님 |
| page | `map` | 산지 패널이 있는 지도 |
| ui_language | `en` / `ko` / `ja` | `track()`이 모든 이벤트에 붙이는 기존 측정기준. 별도 `lang` 파라미터는 없다 |
| selected_region, measurement_version | 기존과 같음 | `measurement_version`은 3 |

이름, 이메일, 문의 내용, URL은 보내지 않는다. `deploy/ga_setup.py`는 바꾸지 않는다. `country`와 `region_name`은 이벤트에 실리지만 맞춤 측정기준으로 등록하기 전에는 표준 보고서 축으로 쓸 수 없다. 산지 id와 화면 언어는 기존 `region`, `ui_language`로 바로 나눌 수 있다.

지표는 **detail_open이 있는 세션 가운데 visit_intent_click도 있는 세션의 비율**이다. 코드는 `detail_open`을 보내지 않는다. GA가 `select_climat`와 `select_feature`로 만든 기존 파생 이벤트다.

GA4 탐색 분석에서 설정 변경 없이 계산한다.

1. 자유 형식 탐색을 만든다.
2. 세션 세그먼트 A: 이벤트 이름이 `detail_open`인 세션.
3. 세션 세그먼트 B: 이벤트 이름이 `detail_open`인 세션이면서 이벤트 이름이 `visit_intent_click`인 세션. 순서는 따지지 않는다.
4. 측정항목은 세션 수. 비율은 B ÷ A.

같은 세션에서 상세를 연 뒤 버튼을 누르는 순서만 보려면 닫힌 퍼널 `detail_open` → `visit_intent_click`의 완료율을 쓴다. 그 완료율은 위 세션 교집합보다 작거나 같다. 버튼을 여러 번 눌러도 세션 비율의 분자는 1이다. `contact_sent`의 `kind=visit`는 문의 전송이고, 방문 의사 클릭과 같지 않다.

### 2026-12-14 첫 화면 산지 안내
- 홈(`/`, `/?lang=en` 포함)의 첫 방문에만 짧은 안내와 산지 칩을 띄운다. 칩은 보르도·부르고뉴·바롤로·상파뉴이며, 앱에 카메라 범위와 3D 지형이 있는 산지만 나온다.
- `hint_shown`은 안내가 보일 때 한 번, `hint_dismiss`는 닫기나 Esc일 때, `quickpick_click`은 칩을 누를 때 보내고 `region`은 그 산지 id다.
- `region`은 기존 맞춤 측정기준이다. 새 측정기준은 없다. `deploy/ga_setup.py`를 다시 실행하지 않는다. 안내 문구는 파라미터로 보내지 않는다.
- 지도를 움직이거나 상세를 열면 안내를 닫고 localStorage(`winegis.firstVisitHint`)에만 남긴다. 이 경우는 `hint_dismiss`로 세지 않는다. `?region=`·`?focus=`·공유·산지 페이지처럼 이미 목적지가 있는 주소와, 둘러보기를 끝낸 브라우저에는 안내를 띄우지 않는다.
- 칩은 `select_feature`(feature_kind=`region`)를 연다. `detail_open`은 기존처럼 그 선택 이벤트에서 파생되며 코드에서 직접 보내지 않는다.

### 2026-12-22 로딩 성능 (코드만, GA 등록은 승인 후)

국가별 속도는 GA4 기본 측정기준 `country`(방문자 위치)로 나눈다. 기존 이벤트 파라미터 `country`는 산지의 국가이므로 다르다.

| 이벤트 | 발생 시점 | 파라미터 |
|---|---|---|
| web_vitals | `web-vitals`가 지표를 처음 보고할 때, 지표마다 페이지당 1회 | metric_name=LCP/TTFB/INP/CLS/FCP, metric_value_ms(정수), metric_rating=good/needs-improvement/poor, page_type=map/shared_map/embed/info, non_interaction |
| map_perf | 지도의 첫 `idle`, 페이지당 1회 | map_first_load_ms, map_first_idle_ms(페이지 이동 시작부터 걸린 정수 밀리초), region_id(지도를 처음 열 때의 산지), page_lang, non_interaction |

- `metric_value_ms`는 반드시 `metric_name`으로 필터한다. CLS는 밀리초가 아니라 점수 × 1000이다. 0.1은 100으로 기록된다.
- CLS와 INP는 탭을 처음 숨기거나 떠날 때의 값이다. 돌아온 뒤 나빠진 값과 뒤로 가기 캐시에서 복원한 페이지의 값은 보내지 않는다. INP는 조작이 없으면 보내지 않는다.
- 첫 `idle` 전에 탭을 숨기거나 떠난 방문은 `map_perf`가 없다. 느린 국가일수록 이런 방문이 많을 수 있으므로 평균과 함께 `page_view` 대비 `map_perf` 수를 본다.
- 일반 지도(`plan`)는 빈 스타일로 시작한다. 이때의 `load`는 보이는 지도가 아니므로 `map_first_load_ms`를 비우고, 실제 스타일이 들어온 뒤의 첫 `idle`만 보낸다.
- MapLibre는 실패한 타일도 로딩이 끝난 것으로 본다. 타일이 빨리 실패하면 `map_first_idle_ms`가 오히려 낮아지므로 같은 국가의 `map_load_error`를 함께 본다.
- 첫 `idle` 전에 지도를 움직이면 그 이동에 필요한 타일까지 포함된다.
- `analytics.ts`를 쓰지 않는 `/business`, 정적 산지 가이드, 정적 정보 페이지(`/about`, `/privacy` 등)는 두 이벤트를 보내지 않는다. 현재 `page_type=info`는 `/contact`뿐이다.
- 맞춤 측정기준 `metric_name`, `metric_rating`, `page_type`, `region_id`와 맞춤 측정항목 `metric_value_ms`, `map_first_load_ms`, `map_first_idle_ms`(단위 밀리초)를 `deploy/ga_setup.py`에 추가했다. `page_lang`은 이미 등록된 `ui_language`와 값이 같아 등록하지 않는다. 등록 전 데이터에는 적용되지 않는다.
- GA 맞춤 측정항목은 합계와 평균을 낸다. 75번째 백분위수는 BigQuery 내보내기로 계산한다.
- 브라우저 검사: `CHROME=... node web/scripts/perf-analytics.mjs http://127.0.0.1:8090`. Google 전송은 차단한다.

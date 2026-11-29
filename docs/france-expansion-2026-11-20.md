# 프랑스 산지 병렬 보강 — 2026-11-20

## 상태

- 기존 4개 산지는 [경계·검색 복구](france-existing-geometry-2026-11-20.md)와 [생산자·뀌베 보강](france-existing-content-2026-11-20.md)을 분리해 로컬에 반영했다. 보르도의 Pessac-Léognan 상세에는 [2026년 11월 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-e28efa61-5405-45cc-a24d-28f73e6589f6/telechargement)을 연결했다. 조건부 허용 품종은 개별 와인의 실제 블렌딩과 별개다.
- 신규 10개 산지는 승인된 시안대로 **로컬 서비스 지도·검색·상세·산지 메뉴**에 연결했다. [대표 생산자 23곳과 뀌베 28종](france-new-producers-2026-11-20.md)을 26개 원산지에 직접 연결했다. 전체 생산자 목록이나 전체 카탈로그가 아니다. 후속 [RVF 중심 생산자·뀌베 보강](france-rvf-content-2026-11-20.md)은 별도로 기록했다.
- 운영 지도/데이터·배포 설정 변경, 배포·커밋·push는 하지 않았다.
- 이후 커밋 `9d28fd0`으로 2026-11-20 운영에 반영되었다. 위 문장은 작업 시점의 기록이며, 운영 확인 값은 [릴리스 노트](releases/2026-11-20-france-regions.md)에 있다.

## 신규 1차 카탈로그

| 산지 | 명칭 | 벡터 대상 | 명칭만 확인 |
| --- | ---: | ---: | ---: |
| 알자스 | 66 | 66 | 0 |
| 보졸레 | 12 | 12 | 0 |
| 루아르 | 37 | 32 | 5 |
| 쥐라 | 7 | 7 | 0 |
| 랑그도크 | 4 | 4 | 0 |
| 루시용 | 6 | 6 | 0 |
| 프로방스 | 10 | 6 | 4 |
| 남서부 | 4 | 4 | 0 |
| 사부아 | 9 | 9 | 0 |
| 코르시카 | 9 | 9 | 0 |
| **합계** | **164** | **155** | **9** |

- 공식 명칭·INAO ID/세부 선택 조건·확인일·대표 와인 근거: [북부 4곳](france-north-sources-2026-11-20.md) · [남부/동부 6곳](france-south-sources-2026-11-20.md). 품질 등급과 보완 지리 명칭(DGC), 지역 색, 포도 품종을 구분한다.
- INAO 공개본의 명칭과 실제 벡터를 사용한다. 9개 미확보 명칭에는 점·면·중심·bbox를 만들지 않는다. 로컬 타일은 [INAO 배포본](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)(Licence Ouverte)의 표시용 파생물이며 법적 필지도, 식재도, 소유도 아니다.
- 공개 SHP를 별도 Python GIS 도구로 대조했을 때 **25행**에서 링 해석 또는 위상 오류를 관찰했다(북부 9, 남부 16). 원본을 임의 수정하지 않았다. 타일 생성·샘플 표시는 해당 오류가 모두 해소됐거나 기존 지도에서 사용자 경로가 완성됐다는 의미가 아니다.
- 산지 선택을 필터로 쓰지 않는다. 전체에서는 산지 이름·색, 확대하면 AOC와 세부 명칭이 표시된다. 같은 공개 도형을 공유하는 루시용 AOC는 별개의 구획으로 색을 나누지 않는다. 경계 없는 명칭은 검색·목록·상세에서 안내하며, 카메라 이동·지도 강조는 만들지 않는다.

## 로컬 재현

사용 원본은 INAO의 `2026-11-09-delim-parcellaire-aoc-shp.zip`이다. ZIP CRC와 SHA-256(`6c1bd8aa53283b5aaabd845b9b56442ca74f2c5a52e894eaec9262425802d97a`)을 확인했다.

```sh
go run ./cmd/pipeline france -inao <2026-11-09 SHP/SHX/DBF 공통 경로> -out .tmp/france-build
WINEMAP_FRANCE_TEST_DIR="$PWD/.tmp/france-build" go test ./cmd/pipeline -run '^TestFrance' -count=1
go test ./internal/aoc -run '^TestFrance' -count=1
CHROME=<chrome-headless-shell 경로> node web/scripts/bordeaux-regulation.mjs http://127.0.0.1:8090
CHROME=<chrome-headless-shell 경로> node web/scripts/france-integration.mjs http://127.0.0.1:8090
```

`france.json`은 출처·원본명과 산지/명칭별 상태, `france.pmtiles`는 `areas`·`outlines`·`labels` 레이어를 제공한다. 두 파일을 기존 데이터가 있는 같은 서버 데이터 디렉터리에 함께 둔다. 둘 다 없으면 신규 지도 메뉴는 숨기되 출처가 있는 생산자·와인은 계속 로드한다. 한쪽만 있거나 원본 판본이 맞지 않으면 기동을 중단한다. 기존 데이터 업로드 명령은 파일을 별도 열거하지 않지만 이번에는 실행하지 않았다.

## 새 타일 검사

- 155개 명칭에 원본 폴리곤 2,981행을 연결했다. `TestFranceArchive`에서 155개 모두 기준점이 속한 z13 타일에 해당 ID의 면과 라벨이 있음을 확인했고, 나머지 9개에는 도형 메타데이터가 없음을 확인했다.
- 시안용 최초 빌드는 최대 gzip 타일 약 597 KiB, 400 KiB 초과 2개였다. 중간 줌의 면·이름은 유지하고 필지 상세선을 z12 이상에 전송한 결과 최대 **309 KiB**, 초과 **0개**다. 12,464개 타일 주소와 z12–14 피처의 좌표·명칭 ID는 보존했다. [압축 전후 및 원본 위상 대조](france-tile-qa-2026-11-20.md)
- 보이는 범위의 타일을 요청하는 공통 레이어 하나를 사용한다. 확대 시 기존 프랑스 구역과 신규 10개 탐색 범위에만 IGN 고해상도 배경을 요청한다. 탐색 범위나 IGN 참고 배경은 AOC·소유 경계가 아니다.
- 전체 보기와 알자스 확대 시안은 이 타일에서 디코딩한 면을 바탕으로 제작했다. 바탕의 국가 참고 경계는 [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/)이며, 지형·지질 레이어의 제품 연결이나 실기기 검증은 하지 않았다.

## 제품 연결 검증

- 로컬 서버에서 전체 164개 명칭을 원어로 검색해 종류·ID와 bbox 유무가 색인과 일치하는지 확인했다. 신규 생산자 23곳·와인 28종·26개 원산지의 와인 양방향 연결을 전수 검사했다. 프랑스 타일이 없는 호환 기동도 확인했다.
- 최종 웹 빌드와 최적화 타일에서 한·영·일 × 데스크톱·390px 모바일 브라우저 6조합 통과: 이전 산지를 선택한 채 알자스 이동 → 개요와 AOC 면·라벨 확인 → 지도에서 Schlossberg 선택 → 뀌베와 원산지 왕복 → 경계 없는 Cassis 검색·상세(확대·강조 없음) → 보르도↔알자스 → 공유 링크·새로고침 후 언어와 배경 유지. 모바일은 일반지도, 데스크톱은 위성으로 검증했다. 별도 모바일 알자스·코르시카 × 일반·위성 4조합에서 IGN 배경과 신규 면·이름도 확인했다.
- 최종 390px 흐름은 랑그도크·루시용이 겹치는 z10 통과를 포함한다. 각 언어에서 압축 프랑스 타일 본문 25개·약 1.41 MiB, 개별 최대 약 295 KiB가 전송됐다. 여러 화면을 합친 로컬 Chromium 에뮬레이션 수치이며 모바일 첫 화면 단독 전송량, 실기기 FPS 또는 운영 CDN 지표가 아니다.
- 기존 Butteaux·Sainte-Foy·Visan 브라우저 회귀 3조합, 웹 빌드·Vitest 278개(1개 제외), `go vet`, 변경 Go 패키지 staticcheck 통과. Go 전체 테스트는 로컬 기본 데이터가 없는 변경 전 HEAD에서도 패닉이 재현되는 `TestPrioratClassification`을 제외했고, 전체 staticcheck는 미수정 `internal/share`의 기존 ST1013 경고로 통과하지 않았다.

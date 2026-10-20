# 외주 지역 추정 반영 — 2026-10-20, 로컬

사용자가 지역 추정의 한계와 납품 불일치를 안내받은 뒤 남은 점 반영을 명시적으로 요청했다. **밭을 식별한 위치로 승격하지 않고** `location_method: area-estimate`로 연결했다. 커밋·운영 배포 없음.

## 반영 결과

- 기존179개 연결 자료는 보존. 기존 미연결23곳 중 **22곳에 후보점23개 추가**, Silver Belt1곳은 좌표가 없어 미연결 유지.
- Park Avenue는Chardonnay/Pinot Noir 두 점이며 각각1,000m/4,900m 후보 반경을 유지. Dutton Ranch는JSON의집합 항목을확정하지 않고 사용자가 명시한GeoJSON Shop Block후보만추가. 현행Kistler공급블록이라고확정하지 않음.
- 납품의유력후보Laguna Ridge·Stock Ranch·Stone Flat도 식별이확정되지않아 같은후보등급으로반영. 기존Quicksilver·Branding Iron·Element28·Kistler4점은변경하지않음.
- **202개 목록: 기존출처 연결179개 + 위치미확인 후보22개 + 좌표없음1개.** 지도 연결201개를201개 밭 위치 확인으로 표현하지 않는다. 실제미확인식별은후보22개에도남아있다.

| 산지 | 기존 경계/등록 구역 | 기존 대표점 | 위치 미확인 후보 | 좌표 없음 | 목록 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 나파 | 43 | 15 | 8 | 0 | 66 |
| 소노마 | 8 | 44 | 14 | 1 | 67 |
| 윌래밋 | 9 | 60 | 0 | 0 | 69 |
| 합계 | 60 | 119 | 22 | 1 | 202 |

## 표시·의미

- 지도 이름 앞`?` 및범례로 위치미확인지역추정을알린다. 기존검토추정점`≈`와구별한다. 상세에실제밭내부점아님/후보반경은측정오차아님을KO/EN으로표시한다.
- 반경을줄이거나점위치를흩뜨리지않았다. Lauren·CIX·Park Avenue Chardonnay, UV-SL·Silver Eagle의동일좌표는후보중심이겹치는것이지같은밭의증거가아니다. 겹친점도이름검색으로각각선택할수있다.
- 광역후보는줌9부터표시하고 줌12미만에서는서버가후보점만반환한다. 무거운재배면은종전대로줌12부터현재화면범위만로딩한다. 산지선택으로숨기지않는다.
- Park Avenue 상세에서두후보별확대가가능하고각반경을따로카메라범위에반영한다. 하나의확정된밭경계나두곳의실제소재지가확인된것은아니다.
- 후보APN·범위계산근거·출처는[반영 manifest](us-vineyard-area-estimates-2026-10-20.json) 및공개GeoJSON에유지한다. 후보필지를생산자소유·계약재배의증거로쓰지않는다. 실제경계로새폴리곤을반영하지않았다.

## 추가 후보 목록

| 산지 | 밭 | 후보점 수 | 후보 범위 반경 |
| --- | --- | ---: | --- |
| 나파 | Starling Crossing Vineyard | 1 | 4900m |
| 나파 | Lattice Run | 1 | 1400m |
| 나파 | Hawk's Cradle | 1 | 9750m |
| 나파 | Pellet Ranch | 1 | 950m |
| 나파 | Fog Break Vineyard | 1 | 2300m |
| 나파 | Vaca Vista Vineyard | 1 | 4650m |
| 나파 | Air Show Vineyard | 1 | 2350m |
| 나파 | North Rancho | 1 | 4450m |
| 소노마 | CIX | 1 | 1000m |
| 소노마 | Lauren | 1 | 1000m |
| 소노마 | Park Avenue | 2 | Chardonnay 1000m / Pinot Noir 4900m |
| 소노마 | UV | 1 | 1300m |
| 소노마 | UV-SL | 1 | 1700m |
| 소노마 | Dutton Ranch | 1 | Shop Block 300m |
| 소노마 | Laguna Ridge Vineyard | 1 | 250m |
| 소노마 | Stock Ranch | 1 | 200m |
| 소노마 | Stone Flat Vineyard | 1 | 400m |
| 소노마 | Saxon Priest Vineyard | 1 | 2600m |
| 소노마 | Northern Spy Vineyard | 1 | 4650m |
| 소노마 | Black Emerald Vineyard | 1 | 1000m |
| 소노마 | Silver Eagle Vineyard | 1 | 1700m |
| 소노마 | Dutton Bodega Vineyard | 1 | 3850m |

Silver Belt Vineyard는새납품에도좌표가없으므로임의좌표를생성하지않았다.

## 검증

- `go build ./cmd/server` 및 밭 관련 Go 테스트, `go vet ./...` 통과. 새 서버 `127.0.0.1:18101`에서 갱신 콘텐츠를 실제 로딩했다.
- 웹 TypeScript·Vite 빌드 통과, Vitest **24파일/124검사 통과**. 최초 실행에서는 변경 전 viewport 테스트가 줌11에서 요청이 없다고 가정하여 실패했고, 새 저줌 후보점 전용 요청 계약을 직접 검사하도록 갱신했다.
- Python 관련 **12검사 통과**, importer 재실행 파일 해시 동일. 기존179곳 geometry와 대상 외 카탈로그 항목이 이전과 정확히 같음을 별도 비교했다.
- `area-vineyards.mjs` 통과:22개 API/23점, 개별·합친 카메라 범위, 저줌 후보점만 반환,22개 모두 이름검색→지도 표시, Hawk/Shop Block 직접 클릭, Park의두후보별확대,KO/EN·모바일·새로고침,Silver Belt좌표없음. 렌더링·언어전환 후 비동기 데이터/라벨 준비를 기다리도록 검사도 수정했다.
- `registered-vineyards.mjs` 통과:기존108개 추정점 API/오차 및 기존검색·직접클릭·출처·KO/EN·모바일 회귀. `us-vineyard-locations.mjs` 통과:전체202개 API·GeoJSON 동일,201지도연결/1좌표없음,기존Hirsch/ToKalon 클릭·KO/EN·모바일·새로고침. Park의여러후보반경은API에서최댓값을표시하므로 검사도복수점계약을검사하도록갱신했다.
- Hawk’s Cradle 광역 후보, Dutton Shop Block 후보, Park 모바일 경고의 실제 캡처를 시각 검토했다. 기존점과다른`?`표식·미확인문구·반경이표시된다. 새후보의실제밭식별이나소유권을검증했다는뜻은아니다.
- **전체 `go test ./...`는 실패했다.** 파이프라인의 Gironde42/43,Chablis8/27,마을geometry고도샘플과서버의Sainte-Foy·Chablis/koClimats 데이터검사가불일치한다. 이요청의수정범위외이므로고치지않았으며전체Go통과로보고하지않는다. `staticcheck`실행파일이없어미실행. Jev는offline/skipped이며검증근거가아니다.
- 커밋·배포·AWS/운영변경은 수행하지 않았다. `git diff --check` 통과.

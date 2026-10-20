# 미국 밭 외주 27곳 납품 검토 — 2026-10-20

> 이 문서는 최초 납품 검토 snapshot이다. 이후 사용자가 미식별 지역 후보 반영을 명시 요청해22곳/23점을추가했다. [현행 반영 기록](us-vineyard-area-estimates-2026-10-20.md)을 따른다.

## 당시 결론

- 외주 분류: 확인 1곳·유력 후보 6곳·복수 밭 묶음 1곳·미확인 19곳. 전부 위치를 찾은 납품이 아니다.
- 원문·공공 GIS를 재확인해 **추정 대표점 4곳을 로컬 반영**했다. 정확한 GPS나 밭 경계로 승격하지 않았다.
- 유력 후보 3곳은 이름↔필지 근거 부족으로 보류, Dutton Ranch는 복수 밭 묶음으로 좌표 미반영, 미확인 19곳은 그대로 남겼다. 총 **23곳 미연결**이다.
- 기존 202개 목록은 **179개 연결(경계/등록 구역60·대표점119), 23개 미연결**. 나파58/66, 소노마52/67, 윌래밋69/69. 물리적 추정점108개(공공자료·지도정합96/Google12)이며 별칭 Eastside는 El Diablo와 같은 점이다.
- 생산자·뀌베 데이터와 기존 175곳의 위치 자료는 변경하지 않았다. 커밋·운영 배포 없음.

## 반영한 4곳

| 산지 | 밭 | 참고 오차 | 재확인한 연결 근거와 한계 |
| --- | --- | ---: | --- |
| 나파 | Quicksilver Vineyard | ±250m | 이름 있는 과거 생산자 지도 ↔ Bella Oaks Lane 필지의 특징적인 오목부·남서 꼬리 형태. 2점 정합이므로 측정 오차 아님. 이름과 APN을 직접 함께 적은 문서는 미확보. |
| 나파 | Branding Iron Vineyard | ±300m | 생산자 경계 주석 사진 ↔ 하천 굴곡·주택/참나무·농로/건물·저수지와 공공 필지 형태 일치. 8.5에이커 공급 블록은 26.92에이커 필지의 일부이며 세부 블록 미확인. |
| 나파 | Element 28 | ±400m | Demeter 이름·주소 ↔ 공공 필지 ↔ CEQA Nickel Vineyard 허가 및 같은 허가의 ECP 8개 블록. 대표점은 허가 블록들 사이에 있어 식재열 내부점이 아닌 블록 묶음의 대표 위치다. 2008허가 도형은 현재 식재 경계로 쓰지 않음. |
| 소노마 | Kistler Vineyard | ±300m | 원래 Nelligan Road estate/와이너리 역사 ↔ 2995주소의1979와이너리 허가·Kistler 양조자 농업 신청·식재 영상. 원래1980년대 Chardonnay 블록 미확인. ACO19-0056은 만료된 신청이지 식재 완료 증거 아님. |

오차는 시각 대조·부지 식별의 참고 여유이며 실측 RMSE·통계적 신뢰구간이 아니다. 카운티 필지를 생산자 소유권의 증거로 해석하지 않는다.

## 납품 오류·재납품 조건

1. **Dutton Ranch 불일치:** 최종 JSON은 `aggregate`/좌표 없음인데 points GeoJSON은 `probable`/본부 필지 좌표다. GeoJSON의 해당 점을 반영하지 않았다. 모든 형식의 상태·좌표를 동일하게 재생성해야 한다.
2. **21개 도형은 실제 밭 경계가 아니다:** 지적 필지와 과거 허가 블록이다. 모두 경계 반영에서 제외했다. 실제 식재/공급 블록이라는 독립 근거와 도형의 의미·시점을 분리해서 제출해야 한다.
3. **유력 후보3곳:** 관련 소유자·거리·고도·면적만으로 이름을 붙이지 않는다. 아래 이름↔필지 연결 근거를 추가한다.
4. 출처 URL·열람일·인용 위치, 좌표 생성 방법·참고 오차·남은 한계를 항목별로 제공하고 JSON/CSV/점/면의 ID·결과 상태를 일치시킨다.

## 남은 23곳과 필요한 데이터

| 산지 | 생산자 | 밭 | 필요한 추가 자료 |
| --- | --- | --- | --- |
| 나파 | Nickel & Nickel | Starling Crossing Vineyard | 재배자명과 밭 이름을 함께 명시한 주소·APN·허가 또는 공식 블록 지도. 면적·품종만 일치하는 후보는 제외. |
| 나파 | Nickel & Nickel | Lattice Run | Sleeping Lady 북쪽 후보를 특정하는 재배자 문서나 이름 붙은 2에이커 블록 지도. 인접성·식재 형태만으로 결정하지 않음. |
| 나파 | Nickel & Nickel | Hawk's Cradle | Hawk’s Cradle 이름과 재배자·필지를 연결하는 유기농 인증·계약재배·허가 자료. Dunn/Beatty 필지로 임의 대체 금지. |
| 나파 | Nickel & Nickel | Pellet Ranch | Pellet Estate/Pellet Vineyard와의 동일성 근거 및 해당 밭 APN·주소. 사진 파일명과 재식재 연도 일치만으로 확정하지 않음. |
| 나파 | Nickel & Nickel | Fog Break Vineyard | 실제 재배자명 및 그 이름이 연결된 CEQA/ECP·필지 자료. Stagecoach 남동쪽·고도만으로 위치 선정 금지. |
| 나파 | Nickel & Nickel | Vaca Vista Vineyard | 재배자·필지 문서 또는 이름 붙은 과거 지도. 30에이커/8에이커와 식재 연도 차이가 블록 변경인지 해명. |
| 나파 | Nickel & Nickel | Air Show Vineyard | 이름과 필지·주소를 연결하는 허가·매매·재배자 지도. 5.5/18에이커 차이 해명. |
| 나파 | Nickel & Nickel | North Rancho | 농장명·재배자·소유자 및 실제 공급 블록. 추정 토지 양도 구역이나 300에이커 전체의 중심점은 불가. |
| 소노마 | Aubert | CIX | CIX 명시 APN·주소·공식 지도 또는 parcel109 측량도. Lauren/CIX/Park Avenue의 동서·사이 관계 충돌 해명. |
| 소노마 | Aubert | Lauren | 2000/2001년 Aubert 취득 기록·식재 허가 등 Lauren과 특정 필지의 연결. 7/8에이커 차이는 보조 검토. |
| 소노마 | Aubert | Park Avenue | 2013년 12에이커 취득 필지와 Park Avenue 이름의 연결. Chardonnay/Pinot 설명이 같은 부지인지 별개인지 확인. |
| 소노마 | Aubert | UV | UV 이름과 Laguna Road의 실제 필지를 연결하는 Valdez 문서·허가·수자원 등록. Lauren/Reuling 인접 설명 및 소유/임차 차이 확인. |
| 소노마 | Aubert | UV-SL | 2012년 Valdez 취득 문서·허가·명시 APN. Silver Eagle·UV·Lucky Well과 같은 밭이라고 임의 통합하지 않음. |
| 소노마 | Kistler | Dutton Ranch | 현행 Kistler 공급 블록의 이름·경계 또는 대표점. 약2000년 Shop Block 기록의 현재 유효성 확인. JSON/GeoJSON 상태·좌표 불일치 수정. |
| 소노마 | Kistler | Laguna Ridge Vineyard | Laguna Ridge라는 밭 이름을 078-020-056/059 등 실제 필지에 직접 연결하는 지도·재배자 문서. 관련 허가의 필지 목록은 단독 증거 아님. |
| 소노마 | Kistler | Stock Ranch | Stock Ranch 이름과 필지의 직접 연결. 075-020-015 허가와 후보019/020/021·084-250-003 사이 분할·경계조정 이력도 해명. |
| 소노마 | Kistler | Stone Flat Vineyard | Parmelee-Hill/Durell 중 Stone Flat 공급 블록의 명시 지도·임차/재배 자료. 인접 필지·Hill 성씨만으로 식별 불가. |
| 소노마 | Kistler | Silver Belt Vineyard | 재배자명, 이름 붙은 지도 또는 라벨/기술자료에서 이어지는 필지 근거. |
| 소노마 | EnRoute (Far Niente Wine Estates) | Saxon Priest Vineyard | 이전 밭 이름·재배자 및 2017/2023 재식재 허가와 현행 이름의 연결. |
| 소노마 | EnRoute (Far Niente Wine Estates) | Northern Spy Vineyard | Graton 인근 Far Niente/EnRoute 취득 필지와 Northern Spy 이름의 연결. 과거21.5/현행17.55에이커 차이 확인. |
| 소노마 | EnRoute (Far Niente Wine Estates); also Freeman, Ernest Vineyards | Black Emerald Vineyard | Black 소유자 또는 Black Emerald 이름이 명시된 필지·허가. Kistler 맞은편이라는 설명만으로 임의 선정 금지. |
| 소노마 | Senses Wines (also B. Wise, Relic, Ferren, Maxem, Sojourn, Valdez Family) | Silver Eagle Vineyard | Valdez 필지 문서·허가 또는 UV-SL과의 동일성 직접 선언 및 정확한 공급 블록. Stoetz Lane이라는 도로명만으로 불가. |
| 소노마 | Senses Wines (grower: Dutton Ranch, Steve & Joe Dutton) | Dutton Bodega Vineyard | 2017~2018년 식재 허가·주소가 적힌 재배 작업 문서·공식 밭 지도. 교회와 거리·고도만 일치하는 후보는 제외. |

## 검토 범위·재현 근거

- 반영4곳은 생산자/인증 원문, 카운티 필지·허가 API, 납품 영상 대조를 재검토했다. 선택한4점이 해당 현행 공공 필지 안에 있음을 확인했다. 원격 원본 이미지2개는 납품 파일과 SHA-256이 일치한다.
- 협회 Kistler 역사 페이지는 브라우징으로 열렸지만 별도 HTTP 요청은403이었다. 카운티 허가·생산자 페이지는HTTP200으로 다시 확인했다. 근거 파일/요청 상태/해시는 [검토 대장](us-vineyard-outsourced-review-2026-10-20.json)에 기록했다.
- 미확인19곳은 외주 납품의 결손·추가 요청을 검토한 것이며, 외주가 수행했다고 적은 모든 웹 검색을 독립 재실행한 것은 아니다. 미확인은 존재하지 않거나 영원히 찾을 수 없다는 뜻이 아니다.
- 납품 원본은 `.tmp/vineyard-27/deliverable/`에 보존했다. `.tmp`는 Git 제외이므로 장기 증빙 보관에는 원본 폴더를 별도 보관해야 한다. 저장소 대장에는 파일 해시와 공개 출처를 남겼다.
- 원래29곳 후속 대장은 당시2곳을 추가한 역사적 snapshot으로 유지한다. 현행 상태는 [전체202개 대장](us-vineyard-coverage-2026-10-20.json)을 따른다.

## 실제 검증

- Python 관련 단위·회귀 검사 **10개 통과** (`PYTHONPATH=scripts`로 실행). 최초 모듈 실행은 경로 설정 누락으로3개import오류가 있었고, 경로를 지정한 재실행에서10개 전체 통과했다.
- `go test ./internal/server -run Vineyard -count=1` 통과. 새 로컬 서버 `127.0.0.1:18100`가 갱신된 콘텐츠를 실제 로딩했다.
- `registered-vineyards.mjs` 통과:108개 추정점 API·오차, 새4점 각각 검색→지도 렌더링→닫기/직접 클릭→출처·추정 안내 검사. 새4점 캡처를 직접 시각 검토했다. 공통 추정 안내의 KO/EN·모바일 흐름은Jessie로 검사했으며 새4점 각각의 영어·모바일 개별 검사는 아니다.
- `us-vineyard-locations.mjs` 통과:202개 전체 API·제공 geometry 일치,179연결/23미연결,기존 대표 밭 클릭·KO/EN·모바일·새로고침.
- `unlocated-vineyards.mjs` 통과:원래66곳 API에서43곳 신규 연결/23곳 미연결 일치,43곳 검색·지도표시,점 직접클릭·기존 소유자GPS 보존·KO/EN·모바일·새로고침.
- 재반영 전후 파일 SHA-256 동일(추정점 importer 멱등성),기존 geometry와 새4곳 이외 카탈로그의 정규화 SHA-256 보존 검사, `git diff --check` 통과.
- UI 코드는 변경하지 않았다. 기존 최신 웹 빌드를 사용했으며 이번에 웹 재빌드·전체Go검사·운영 검증을 실행했다고 주장하지 않는다. Jev 보조 대조는offline/skipped로 실제 검증 근거에 포함하지 않는다.

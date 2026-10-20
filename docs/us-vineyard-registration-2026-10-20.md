# 미국 밭 위치 후속 연결 — 로컬, 전체 미완료

확인일 2026-10-20. 나파·소노마·윌래밋의 기존 목록이 대상이다. 사용자가 공식 지도와 공공 지리 자료를 대조한 **검증된 추정 대표점**을 허용한 후 반영했다. 아래 171개 연결을 만든 단계에서는 Google Maps 좌표·장소 정보를 사용하지 않았다. 이후 2026-10-20 사용자가 Google Maps 사용을 명시적으로 허용했으며, 새 지도 조사 결과는 별도 기록한다. 커밋·운영 배포는 하지 않았다.

## 현재 결과

| 산지 | 경계/등록 구역 | 기존 대표점 | 위치 미확인 후보 | 좌표 없음 | 목록 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 나파 | 43 | 15 | 8 | 0 | 66 |
| 소노마 | 8 | 44 | 14 | 1 | 67 |
| 윌래밋 | 9 | 60 | 0 | 0 | 69 |
| 합계 | **60** | **119** | **22** | **1** | **202** |

**기존 출처 연결179개를 보존하고 위치 미확인 후보22개(23점)를 추가했다. Silver Belt1개는 좌표가 없다.** 지도 연결201개는201개 실제 밭 위치 확인을 뜻하지 않는다. 후보 중심점은실제밭내부점이아니며최대9.75km후보반경을가진다. 사용자가한계를안내받고명시승인한뒤 `area-estimate`로반영했고 `?`와상세경고로기존추정대표점 `≈`와구분한다. [지역 추정 반영 기록](us-vineyard-area-estimates-2026-10-20.md).

기존 물리적 추정점108개(지도정합96·Google Maps12) 및Eastside/El Diablo동일점은변경하지않았다. 카운티이름대조23개나OSM일부블록도밭전체·소유경계확인을뜻하지않는다. 미국또는세산지전수수록결과가아니다. 생산자999개·와인확보468곳/6,061종·생산자위치309곳은이번작업에서변경하지않았다.

- 현행202개별상태·위치근거: [coverage audit](us-vineyard-coverage-2026-10-20.json).
- 기존검토추정점: [registration manifest](us-vineyard-registration-2026-10-20.json).
- 새후보22개/23점: [area manifest](us-vineyard-area-estimates-2026-10-20.json).

## 외주 27곳 최초 검토 snapshot (지역 추정 추가 전)

Quicksilver·Branding Iron·Element 28·Kistler Vineyard **4곳을 추정 대표점**으로 로컬 연결했다. 유력 후보 3곳·복수 밭 묶음 1곳·미확인 19곳은 반영하지 않았다. Dutton Ranch JSON/GeoJSON 좌표 불일치와 지적/허가 도형 21개를 실제 밭 경계로 쓰지 않은 사유 및 재납품 요청은 [외주 검토 기록](us-vineyard-outsourced-review-2026-10-20.md)을 따른다.

## 새 위치의 근거와 한계

1. **Cristom 5개: Jessie·Louise·Marjorie·Eileen·Paul Gerrie.** [소유자의 2025 estate 지도](https://cristomvineyards.com/wp-content/uploads/2025/10/Cristom-Vineyards-Estate-Map-Fast-Facts-October-2025.pdf)를 [2024 Oregon OSIP 정사영상](https://imagery.oregonexplorer.info/arcgis/rest/services/OSIP_2024/OSIP_2024_SL/ImageServer)에 맞춰 내부 지점을 골랐다. 지도 방향, 농로·숲·식재 형태를 대조했고 USGS 고도 조회 결과가 각 밭의 소유자 공개 고도 범위 안에 있는지 별도로 확인했다. **±100m는 시각 검토에 따른 참고 추정이지 측정된 정확도나 RMSE가 아니다.** GPS 실측점 또는 밭 경계를 의미하지 않는다.
2. **Eola-Amity Hills 18개.** [협회 지도](https://eolaamityhills.com/wp-content/uploads/2024/04/Eola-Amity-Hills-Map-2023-Web-OPT.pdf)의 번호와 이름을 대조했다. 독립 OSM 마을 표식 8개로 EPSG:3857 affine 정합, 기준점 최대 잔차 약 91m·leave-one-out 최대 약 179m. 표식 크기까지 고려한 **참고 오차 ±250m**로 표시한다. Bracken·Justice·Koosah·Temperance Hill·Sojeau·Eola Springs·Holmes Hill·Royer·Seven Springs·Oregon Stiling·Von Oehsen·Palmer Creek·Lewman·Zena Crown·Bjornson·Witness Tree·Canary Hill·Carter를 연결했다. 같은 이름의 다른 주/산지 밭은 제외했다.
3. **Ribbon Ridge 9개.** [협회 회화식 지도](https://ribbonridgeava.org/wp-content/uploads/2024/12/ribbon-ridge-ava-map-1021.pdf)와 [협회 안내서](https://ribbonridgeava.org/wp-content/uploads/2024/12/ribbon-ridge-ava-brochure.pdf)를 사용했다. OSM 도로 교차점 4개와 독립 Brick House 지점으로 정합했다. 최대 잔차 약 75m·leave-one-out 최대 약 325m. 회화식 왜곡을 고려한 **참고 오차 ±500m**다. Ridgecrest·Bramble Hill·Sequitur·Upper Terrace·La Spirale·Whistling Ridge·Beaux Freres·Trisaetum·Le Pre du Col을 연결했다. 건물 아이콘 대신 밭 그림 내부를 선택했으나 필지 단위 정확도를 보장하지 않는다. Bramble Hill의 잘못된 기존 표기 Brambill은 바로잡고 예전 검색 별칭과 ID는 보존했다.

4. **Freedom Hill·X Novo·Windhill·Hyland 4개, 참고 ±100m.** 각 공식 블록 지도와 2024 OSIP의 밭 형태·내부 농로·숲·주변 도로를 직접 대조했다. X Novo의 L자 원래 블록과 북동쪽 X Saxa를 구분했고, Windhill은 Windhill Drive/Killin/Hartwick 교차 구조로 확인했다. Hyland는 Walter Scott 책자 18쪽의 북쪽 블록·서쪽 오목한 부분·별도 남쪽 블록을 대조했다. 자동 영상 특징점 매칭은 실패하여 사용하지 않았다. 시각 검토 오차는 측정 정확도가 아니다.
5. **Ken Wright 9개 중 3개는 참고 ±100m, 나머지 6개는 ±1,250m.** 최초 공식 지역 지도 표식은 독립 OSM 마을 기준점 7개로 정합했다(최대 leave-one-out 약 975m). 후속 조사에서 McCrone·Hirschy·Savoya는 2026/02 공식 개별 블록 지도와 독립 2024 OSIP 정사영상을 직접 대조해 내부 식재 구역으로 옮겼다. McCrone의 북동 주택 오목부, Hirschy의 남서 4개 블록·숲으로 분리된 남동 블록, Savoya의 북쪽 Blackburn Road·중앙 연못·곡선 농로·남쪽 식재 구역을 확인했다. Savoya 지도는 북쪽이 왼쪽이므로 시계 방향 90도 회전해서 비교했다. 참고 100m는 시각 검토 여유이지 측정된 RMSE나 실측 정확도가 아니다. 기존 광역 추정과 원본 해시·정사영상 요청/반환 범위·선택 픽셀은 manifest에 보존했다. Carter·Canary Hill·Freedom Hill은 별도 근거를 쓴다.
6. **Martinelli 15개, 참고 ±2,000m.** 공식 인터랙티브 지도에서 생산자가 선언한 표식 위치를 USGS Topo의 고속도로 교차점·Russian River 교량·해안 지형 등 7개 기준점과 정합했다. 최대 leave-one-out 약 1,643m. 와이너리는 확인용일 뿐 밭 점으로 가져오지 않았다. **광역 회화식 지도에 기반한 대략적인 위치이며, 해당 점이 실제 밭 안이라고 보증하지 않는다.**
7. **Ridge Geyserville·East Bench 2개, 참고 ±1,500m.** 공식 북부 지역 지도 원형 표식과 OSM 마을 점 6개를 사용했다. 최대 leave-one-out 약 1,109m. 남부 왜곡이 큰 전 카운티 정합은 거부했다. Lytton Springs는 이 추정점 대신 명시적으로 이름·Ridge 운영자·포도 재배가 표시된 OSM 면의 내부점을 쓴다.
8. **Stermer·Mineral Springs Ranch·Penner-Ash Estate 3개, 참고 ±1,000m.** 공식 Yamhill-Carlton 협회 지도의 이름 붙은 재배 면과 도로 교차점 2개·독립 밭 블록 2개로 정합했다. 최대 leave-one-out 약 657m, 별도 Elk Cove 블록으로 북부 위치를 점검했다. 지도에 있는 Fir Hill을 Fir Crest로 오인하지 않았다.

9. **Williams Selyem Estate·Lewis MacGregor·Drake·Charles Heintz 4개.** [소유자의 2026-06 지도](https://www.williamsselyem.com/wp-content/uploads/2026/06/Williams-Selyem-Russian-River-Valley-Vineyard-Map.pdf)의 이름 붙은 표식을 USGS Topo의 Russian River 굴곡 4개와 US101 교량으로 정합했다. 최대 leave-one-out 약 885m. 독립 OSM Rochioli River Block 및 와이너리 확인점과의 차이는 약 137m·187m였으며, 이 확인점을 밭 점으로 대신 쓰지 않았다. 앞의 세 밭은 참고 ±1,000m, 남부로 외삽하는 Heintz는 ±1,500m다. 지도 표식의 추정 대표 위치로서 GPS 실측·밭 내부 보증·경계가 아니다.

### 카운티·OSM 이름 대조

- [카운티 검토 manifest](us-vineyard-county-links-2026-10-20.json): Martha's·Linda Falls·Quartz Creek·John's Creek·Dragonfly·Carpenter·Barrow Lane·Martin Stelling·Berlenbach·Truchard·FAY·S.L.V.·Bear Track·Kronos·Larry Hyde & Sons·C.C. Ranch·Spring Creek·Rossi·Mina·Beatty Ranch·Sunbasket **21개**. 2026-10-20 활성 와인용 포도 등록 속성의 `site_narrative`/`location_narrative`와 공식 개별 밭 설명을 대조했다. geometry 자체는 기존 2026-10-18 공개 산출물이며 생산자 소유·독점 사용·현재 식재 범위를 뜻하지 않는다. Larry Hyde & Sons는 그 이름의 등록 구역 하나이지 전체 Hyde estate가 아니다.
- 서버가 이름 없는 카운티 구역을 catalog geometry로 연결하지 못하는 문제가 실제 기동 검사에서 발견되어 수정했다. 이름 없는 구역은 여전히 검색/라벨에서 제외하고 검토한 catalog 이름만 표시한다. UI에 등록 구역의 범위 한계를 KO/EN으로 명시한다.
- [OSM 검토 manifest](us-vineyard-osm-links-2026-10-20.json): Goodrich의 원본 `Groodrich` 오기와 공식 도로·하천/블록도를 대조, Elk Cove Estate의 La Bohème/Roosevelt **일부 블록**을 공식 estate 지도와 대조, Lytton Springs는 이름 있는 포도밭 면의 내부 대표점만 사용했다. 와이너리 점은 가져오지 않았다.
- 현재 Abreu Thorevilos는 2019년 취득한 다른 부지이므로, 카운티의 오래된 `THOREVILOS` 이름을 그대로 연결하지 않았다. 공식 현행 페이지와 과거 부지 Ecotone 전환 자료가 반증이다. Rossi는 St Helena Madrona 쪽만 대조했으며 Big Ranch Road의 동명 밭을 제외했다. OSM의 Mendocino Charles Ranch도 Martinelli 밭으로 연결하지 않았다.
- Mina의 포트폴리오 구조화 필드는 Coombsville로 되어 있으나, 공식 2023 단일 밭 와인 페이지는 Diamond Mountain을 명시하고 카운티 Mina 이름/도로와 일치한다. 지역 표기는 해당 명시 자료를 근거로 Diamond Mountain District로 바로잡았다. 원문 간 충돌은 manifest에 남겼다.

OSM 기반 정합점은 원래 ODbL 출처를 추가하고 공개 API/GeoJSON으로 좌표·근거를 제공한다. 기준점 정합 잔차는 밭 위치의 실제 오차를 증명하는 수치가 아니다. 오차를 통계적 신뢰구간으로 해석하지 않는다.

## 구현

- `location_method: map-registration`, `approx: true`, `uncertainty_m`을 위치 자료에 저장하고 API에 제공한다. 잘못된 오차값·점 이외 geometry 등록을 서버에서 거부한다.
- 지도 라벨은 추정점에 `≈`를 붙이고 상세에서 GPS 실측점 아님·참고 추정 오차·원본 지도를 한국어/영어로 안내한다. 실제 경계를 생성하거나 소유권을 추론하지 않는다.
- 실제 브라우저 검사에서 `Drake Estate Vineyard` 전체 검색명이 라벨 해석의 애매한 후보로 대체되어 밭 결과가 사라지는 오류를 재현했다. 이름 검색에 정확한 등록 이름이 있으면 라벨 해석 대신 해당 검색 결과를 유지하도록 공통 SearchBox를 수정했다. Drake·Charles Heintz·Jackass Hill 전체 이름 검색, 추정 오차 문구와 실제 지도 점 렌더링을 회귀 검사한다. 명확하게 해석된 프랑스 마을·와인 라벨 카드는 유지하며 `label.mjs`의 부르고뉴/보르도 라벨·한국어 검색 흐름은 재실행해 오류 없이 끝났다.
- 등록 스크립트는 검토 manifest만 읽고 기존 독립 geometry 교체를 거부한다. 반복 실행은 동일 결과이며 기존 자료를 보존한다.
- 추정점 검색·확대의 `bbox`는 참고 오차 범위까지 포함한 **카메라 범위**다. 원본 Point geometry나 밭 경계로 해석하지 않는다. ±2km인 점을 100m 축척의 필지 위치처럼 자동 확대하던 문제를 실제 화면에서 확인해 수정했다. 별도 면/경계를 만들지 않으며 오차값은 여전히 참고 추정이다.

## 미완료와 제외

- **현재 57개 밭은 위치 미연결**이다. 초기 130개 항목의 개별 웹 검색 기록과 추가 공식 지도·카운티/공공 GIS 조사가 남아 있다. 검색 후보 URL은 audit에 남겼지만 **검색 결과 자체를 위치 검증 완료로 간주하지 않는다.** Google Search 브라우저 확인과 웹 검색은 원문 발견 용도이며 전 항목을 Google에서 검증했다는 뜻이 아니다.
- DuMol 등 추가 공식 지역 지도는 확보했으나 아직 가져오지 못한 밭이 있다. Aubert·Kistler 및 남은 나파 밭은 개별 밭의 지리 근거가 추가로 필요하다. 생산자/법인 주소인 First American 사업체 GIS 점, Google 바탕의 Bergström 약도, 동명 타 지역 밭, 생산자 사무실·시음장·AVA 대표점은 사용하지 않았다. 지도에 이름이 보인다는 사실과 그 좌표 정합이 끝났다는 주장은 구분한다. Oregon Wine Board 전수 atlas는 현재 구축 단계로, 공개 완료 자료로 간주하지 않았다.
- 원본 목록 밖의 모든 밭·하위 블록, 미확인 생산자 소개/와인/좌표, 프랑스 산지 선택 후 미국으로 직접 이동할 때 IGN 배경이 비는 기존 동작은 해결하지 않았다.

## 실제 검증

- Python import 단위검사 27개 통과(Shapely 등 지정 의존성 환경). 기본 Python에서는 Shapely 미설치로 실패했고 의존성을 갖춘 환경에서 다시 실행했다.
- Go 밭 관련 단위검사, `go vet ./...`, staticcheck **2026.2.2**의 해당 패키지 검사 통과. 전역 구버전 staticcheck 2023.1.7은 Go 1.25 코드 분석 중 도구 panic으로 실패해 최신 로컬 도구로 재검사했다.
- 웹 build/타입검사, Vitest 24개 파일·122개 테스트 통과.
- 최신 content로 시작한 로컬 서버에서 등록점 전체 API·Jessie 검색→지도 점 렌더링→닫기→실제 지도 클릭→상세, 추정 오차/출처, 한국어·영어, 모바일 가로 넘침을 검사했다. 데스크톱과 모바일 Jessie 캡처도 직접 확인했다.
- `county-vineyards.mjs`(21개 실제 카운티 연결, Thorevilos 잘못된 이름 연결 방지), `registered-vineyards.mjs`(69개), `us-vineyard-locations.mjs`(202개)로 최신 API·지도 회귀를 확인했다. `named-vineyards.mjs`는 새 Hyde 카운티 연결과 남은 8개 Aubert 미연결을 구분하도록 갱신 후 통과했다. `us-producer-details.mjs`의 생산자 999개·6,061종·309개 위치 API와 지도/생산자/와인 왕복, KO/EN·모바일 검사도 통과했다. 브라우저 결과는 로컬 구현 검증이지 운영 반영의 증거가 아니다.

- 추가 전체 `go test ./...` 실행에서는 파이프라인 테스트가 실패했다: `TestBordeaux`(Gironde 42/기대 43), `TestVillageAliasGeometryBuild`(여러 마을 samples=0), `TestCounts`(Chablis 1er 8/기대 27). 이 작업에서 해당 파이프라인·프랑스 원본은 변경하지 않았지만 기존 실패인지 확정하는 별도 baseline 실행은 하지 않았다. 파이프라인 실패 확인 후 전체 실행의 장시간 진행 중인 서버 테스트는 중단했고, 변경에 해당하는 밭 단위검사는 별도로 재실행하여 통과했다. 전체 Go 테스트 통과로 보고하지 않는다.

- 추가 Python 전체 discover 시도는 범위 밖 의존성(rasterio)과 누락된 상파뉴 원본 `.data/raw/champagne/51029/2026-09-01-communes.json.gz` 때문에 실패했다. 관련 import 27개와 밭 build 4개는 분리 실행하여 통과했다. 전체 Python 테스트 통과로 보고하지 않는다.

- `jev-advice verify --offline`은 skipped를 반환했다. 모델 검증을 통과한 것으로 보고하지 않으며 위 실제 실행 결과가 근거다.

- Beatty Ranch는 `site_narrative`가 아닌 `location_narrative`에 이름이 있는 활성 구역 2개를 공식 재배자의 White Cottage/Keyes 도로 설명과 대조했다. Nickel & Nickel의 실제 공급 블록 전체로 간주하지 않는다. Sunbasket은 Cathy Corison 본인의 Shafer 인터뷰에서 Inglewood라는 도로와 이전 이름 Criscione를 명시한 사실을 확인한 뒤 해당 도로의 Corison 등록 구역으로 연결했다. 주변 임차 4에이커가 별도로 언급되므로 등록 구역을 전체 estate나 정확한 공급 면적으로 해석하지 않는다.

- 전수 브라우저 검사에서 To Kalon 라벨 대기 1회 timeout이 있었고 동일 API/코드의 재실행은 통과했다. 원인은 확정하지 않았으며 반복 재현 여부와 외부 타일/라벨 로딩은 구분한다.

## 이전 추정점 69개 정밀화 후속 snapshot (2026-10-20)

- 69개를 모두 정밀 확정한 것은 아니다. 이번 후속에서 **McCrone·Hirschy·Savoya 3개를 ±1,250m에서 참고 ±100m로 개선**했다. 위치 연결 합계는 그대로 136/202다.
- 당시 추정점 분포: 100m 12개, 250m 18개, 500m 9개, 1000m 6개, 1250m 6개, 1500m 3개, 2000m 15개. 69개 모두 여전히 실측점이 아니다. 나머지 66개 추정점의 추가 정밀화와 별도의 위치 미연결 66개는 서로 다른 미완료다.
- Ken Wright 나머지 6개 상세 블록 지도도 확보했으나 실제 공공 영상의 동일 밭 식별은 끝나지 않아 좌표를 바꾸지 않았다. Bryce/McCrone/Savoya 자동 SIFT 결과는 inlier 부족·행렬 축척 붕괴로 기각했다. McCrone/Savoya는 이후 도로·건물·식재 형태의 수동 대조로 확인했다. Martinelli의 소유자 호스팅 Wine Spectator 2023 지도는 작은 광역 약도여서 정밀화 근거로 가져오지 않았다.
- 변경 범위는 3개 등록점·출처/검토 기록과 회귀 검사다. import 단위검사 1개 및 연속 import의 파일 해시 동일성을 확인했다. 최초 unittest 실행은 PYTHONPATH 누락으로 import 실패했고 `PYTHONPATH=scripts`로 수정 실행하여 통과했다.
- 최신 content로 로컬 서버를 재시작한 뒤 등록점 69개 API·추정 오차·카메라 범위를 전수 대조했고, Jessie 한/영·모바일과 새 McCrone/Hirschy/Savoya 검색→지도 표시→닫기→실제 점 클릭을 검사하여 통과했다. 세 밭 최종 위성 화면도 직접 확인했다. `git diff --check` 통과. 코드 build/전체 테스트는 데이터 및 브라우저 검사만 바뀐 이번 후속에서는 반복하지 않았다. 운영 배포는 하지 않았다.

## 첫 후속 snapshot — 9개 추가, 당시 57개 미완료 (2026-10-20)

이 절의 **66개는 위치가 아예 없던 항목**이다. 위의 기존 추정점 정밀화와 구분한다. 원래 66개 ID와 현재 결과, 발견한 반증·기각 사유는 [별도 대상 대장](us-vineyard-unlocated-66-2026-10-20.json)에 보존했다. 전체 완료가 아니다.

- **Élevée 1개**: [소유자 Vineyard Environment](https://www.eleveewines.com/Terroir/Place/leve-Vineyard)에 직접 기재된 `45N 17′ 8″ / 123W 1′ 53″`를 소수 좌표로 변환했다. 방문 주소·Google 길찾기 정보와 분리했다. [직접 좌표 근거](us-vineyard-official-points-2026-10-20.json). 소유자의 공개 정밀도가 독립 측량 정확도를 의미하지 않는다.
- **John C. Sullenger 1개, 참고 ±100m**: Far Niente가 공개한 **이름·범위가 적힌 항공사진**을 USGS 영상 및 Esri World Imagery와 대조했다. Highway 29·Nickel & Nickel 건물/곡선 진입로·연못·Opus One 원형 건물·남쪽 긴 식재 구역을 확인하고 와이너리 동쪽 식재 구역에 대표점만 선택했다. 처음 살핀 북쪽 후보는 카운티에서 Turnbull로 표시돼 기각했다. 촬영 각도 때문에 사진의 선을 경계로 복제하지 않았다.
- **Bella Union Estate 1개**: 옛 Provenance 부지가 현 Bella Union Estate가 된 사실을 생산자 발표와 현 와인메이커 인터뷰로 확인했다. 그 주소 `1695 St. Helena Hwy`의 활성 카운티 구역 `3227262`를 연결했다. 카운티 46에이커와 현재 식재 35.57에이커는 서로 다른 의미다. 옛 Bella Oaks Lane의 25에이커 밭이나 정확한 소유 경계로 대신 해석하지 않는다.
- **Arcus·Knudsen·Aegrina·Meredith Mitchell·Tsai·Bella Vida 6개, 참고 ±250m**: [LIVE 공개 지도](https://livecertified.org/visit)의 **밭 유형 표식**을 사용했다. 와이너리/시음장 표식과 분리된 entity ID·이름·좌표를 보존하고 각 재배자/소유자 설명 및 독립 OSIP 2024 항공사진과 대조했다. 지도는 OSM 바탕이다. 표식은 밭 부지의 접근부·건물·나무 근처일 수 있으며 식재 열 내부나 필지 중심을 보증하지 않는다. 새 점을 만들기 위해 생산자 주소를 지오코딩하지 않았다. Bella Vida는 현 소유자가 [LucidWild로의 이름 변경](https://lucidwildestate.com/about-lucidwild-estate/)을 명시한 사실을 함께 확인했다. 250m는 검토 여유이지 측정된 정확도/RMSE가 아니다.

당시 snapshot은 **145/202개 연결(경계·등록 구역 59개, 대표점 86개), 57개 미연결**이다. 추정 대표점은 **76개**(100m 13개, 250m 24개, 500m 9개, 1000m 6개, 1250m 6개, 1500m 3개, 2000m 15개)다.

### 계속 남은 근거 문제

- Far Niente의 Starling Crossing CMS 갤러리에는 **Martin Stelling이라고 적힌 다른 밭 사진**이 있어 연결하지 않았다. 이름만으로 맞추면 잘못된 위치가 된다.
- Dutton Ranch는 소유자가 여러 밭으로 설명하는 집합이므로 본사 점 하나로 대체하지 않았다. Thorevilos는 동명의 과거 밭과 현재 밭을 구분한다.
- Senses·Ridge 지역 약도의 시험 정합은 수 km 규모의 독립 기준점 오차가 있어 새 밭 위치로 수입하지 않았다. Penner-Ash 약도의 Élevée 표식도 소유자 직접 GPS와 비교해 약 2km 어긋나 기각했다.
- Kistler의 공식 개별 밭 페이지 8개·공개 사진 48개도 살폈지만, 지리 기준점 없이 땅·포도·지상 사진만으로 밭 위치를 확정하지 않았다. 미연결은 검색으로 밭을 찾을 수 없다는 뜻이 아니라 **아직 위치 연결 검증을 끝내지 못했다는 뜻**이다.

### 이번 후속 실제 검증

- 관련 Python 단위검사 5개 통과. 직접 GPS·카운티·등록점 import의 반복 실행 동일성 및 독립 geography 교체 거부를 검사한다.
- 최신 콘텐츠 로컬 서버에서 `unlocated-vineyards.mjs`: 원래 66개 API 상태(신규 9/잔여 57), 신규 9개 전체 이름 검색·지도 geometry 렌더링, 신규 점 클릭·상세 재진입, Élevée 직접 GPS, KO/EN·모바일·새로고침 통과. 마지막 Tsai PC·모바일 화면을 직접 확인했다.
- 최초 새 브라우저 검사에서는 카운티 query URL과 geometry source URL을 혼동한 assertion, 검색 결과의 부가 표기를 고려하지 않은 exact-name locator가 실패했다. 실제 API 계약과 기존 검색 스크립트의 prefix-name 방식에 맞춰 고친 뒤 재실행했다. 실패를 빈 결과로 우회하지 않았다.
- 데이터·import·검사 스크립트만 바뀐 후속이다. 이전 코드 build/전체 테스트 결과와 구분하며, 운영 배포는 하지 않았다.
- 같은 최신 로컬 서버에서 추가 회귀: `us-vineyard-locations.mjs` **202개 전체 API / 145개 연결·57개 미연결**, 원본 geometry 보존·canonical 지도 클릭·KO/EN·모바일·새로고침 통과. `registered-vineyards.mjs` **76개**, `county-vineyards.mjs` **22개** API와 기존 사용자 흐름도 통과했다. 3개 import 재실행 전후 카탈로그·geography SHA-256 동일, `git diff --check` 통과.


## 추가 후속 — 원래 66개 중 35개 연결, 31개 미완료

첫 후속 9개에 26개를 더 연결했다. 현재 수치는 위 표와 JSON 대장이 기준이다. 커밋·배포하지 않았다.

- **윌래밋 5개**: Fir Crest·Bergström·Winery Block·Silice는 생산자/협회 설명, 정확한 공개 지적 주소와 식재 형태, OSIP 2024 영상을 대조했다. Durant는 소싱 생산자가 직접 공개한 GPS를 다른 생산자 설명과 대조한 추정점이며 소유자 실측 좌표로 분류하지 않았다. 소규모 Winery Block과 이웃 Silice를 구분하고 Bergström 남쪽 밭과 도로 북쪽의 잘못된 후보를 구분했다. 기존 목록 69개는 모두 연결됐으나 누락 밭의 전수 완료를 뜻하지 않는다.
- **소노마 4개**: Kanzler·Trenton Roadhouse·Vine Hill·Hallberg는 생산자가 명시한 홈/와이너리 밭이라는 사실과 공공 지적 부지·실제 식재 구역을 대조했다. 건물 주소를 그대로 밭 점으로 쓰지 않았으며 전체 소유 경계·독점 소싱 블록으로 해석하지 않는다.
- **나파 8개 추정점**: Thorevilos·Las Posadas·Cappella·Madrona Ranch·Sugar Shack·DeCarle·Grand Sky·Trailside. [공개 포도밭 부담금 명부](https://napa.legistar.com/View.ashx?GUID=1B0919EC-99DD-4409-A409-0999426F434C&ID=14123967&M=F)의 상업 포도밭 소유 법인·APN·식재 면적, 공공 필지와 현재 위성 식재 열을 생산자 설명 및 직접 인터뷰와 함께 대조했다. Grand Sky는 3개 FN Land 필지의 식재 128.57에이커·현 생산자 129.45에이커·카운티 옛 BIG SKY·2021년 인수 인터뷰를 종합한 교차 출처 추정이다. 생산자가 APN이나 옛 이름을 직접 공표한 것처럼 말하지 않는다.
- **Thorevilos 정정**: David Abreu 직접 인터뷰는 2019년 인수한 **601 Mund Road의 옛 Arns를 현재 Thorevilos**라고 명시한다. 180/320 Mund Road의 옛 Thorevilos/현 Ecotone과 구분했다. 이전 조사 메모에서 두 밭을 뒤집어 적었던 설명은 대상 대장에서 바로잡았다. Cappella 역시 일반 시립 공동묘지 필지와 성당 소유 포도밭을 구분했다. Trailside의 새 와이너리 우편 주소는 밭 좌표로 쓰지 않았다.
- **Mary’s Block**: Spottswoode가 공개한 2025 블록 지도와 Spring Creek·Madrona Avenue·Hudson Avenue·정원/건물 배치를 현재 위성 및 공개 필지에 대조했다. 남동쪽 소규모 블록의 참고 ±250m 대표점이며 정확한 1.07에이커 경계를 만들지 않았다.
- **El Diablo와 Eastside**: [Senses 공식 기술서](https://www.senseswines.com/wp-content/uploads/2020/02/2019-Senses-Wines-Chardonnay-UV-El-Diablo-Sheet-1.pdf)가 동일 밭이라고 명시한다. 수질위원회 공개 허가가 특정한 9020 Eastside Road의 Valdez/Ernst 부지와 실제 식재 구역에 점 하나만 만들었다. 허가서의 배수관 공사 GPS를 밭으로 오인하지 않았다. 두 검색 이름은 보존하고 실제 지도는 El Diablo를 대표 이름으로 사용한다.
- **Pagani Ranch**: Biale 기술서와 재배자 자료의 Dunbar Road/Highway 12 교차·흰 헛간, 공공 필지 및 위성 식재 열을 대조했다. 기존 Ridge 전 카운티 약도 정합 대신 현장 식별 자료로 연결했다.
- **State Ranch**: 새 소유자 David Duncan·Nate Weis 직접 인수 인터뷰의 옛 Keller·36에이커·Kapcsandy 건너편 교차점, 카운티 KELLER YOUNTVILLE 등록 구역 3227303을 연결했다. 2025 명부의 Silver Oak 법인 APN 031-180-055, 식재 35.89에이커가 독립 확인된다(등록 구역과 공공 필지 중첩 약 96.55%). 카운티 등록 면은 생산자 설명의 23에이커 또는 11에이커 소싱 블록과 동일한 정확한 경계가 아니다.
- **Durell**: Dunstan 소유자/현장 방문 설명과 소노마 공공 필지 조정 문서의 명시적인 Durell Ranch·Price Property·540.78에이커, 현재 540.76에이커 필지와 식재 열을 대조한 ±500m 대표점이다. Kistler의 특정 계약 구역 또는 전체 610/750에이커의 단일 소유를 뜻하지 않는다.
- **B.A. Thieriot·Perry Ranch·Hillcrest**: 생산자 제공 Senses 지역 지도에서 집·학교·마을/밭 아이콘의 잘못된 대응점을 수정했다. OSM 마을 4개와 Wikidata의 Bodega Saint Teresa 교회로 similarity 정합, 최대 잔차 약 1,039m·leave-one-out 약 1,673m. **참고 ±2,000m의 넓은 약도 대표 위치**로 실제 식재 내부를 보장하지 않는다. 앞서 잘못된 아이콘으로 계산한 수 km 오차 결과는 사용하지 않았다. Hillcrest의 3411 주소 필지가 숲/주택뿐인 사실도 확인해 그 주소를 밭 GPS로 대신 쓰지 않았다.

남은 31개는 JSON 대장의 미연결 항목이다. 이름 검색 결과는 있어도 아직 그 이름과 특정 지리 위치를 대조한 근거가 통과하지 못했다. 미연결을 숨기거나 인근 다른 밭·와이너리·AVA 중심점으로 채우지 않는다. 이 작업을 전체 완료로 표시하지 않는다.

### 최신 로컬 검증

- 관련 Python 단위검사 **6개 통과**. 공유 동의명은 한 geometry를 재사용하고, 반복 실행과 기존 독립 geometry 보호를 검사했다. 처음 잘못된 Python 모듈 경로로 실행한 검사는 실패했으며 `PYTHONPATH=scripts`로 실제 재실행한 결과다.
- `go test ./internal/server -run 'USVineyard|USProducer|Wine' -count=1` 통과. 전체 Go/웹 빌드 또는 전체 테스트 스위트를 이번 데이터 후속에서 다시 실행한 것은 아니다. 로컬 최신 콘텐츠 로딩도 성공했다.
- `unlocated-vineyards.mjs`: 원래 66개 API 상태 **신규 35개/잔여 31개**, 새 연결 35개 전체 이름 검색·실제 지도 렌더링·점 클릭·직접 GPS·KO/EN·모바일·새로고침 통과. Eastside는 공식 동의명에 따라 El Diablo 지도 객체로 클릭되는 흐름을 별도 검증한다.
- `registered-vineyards.mjs` **물리적 추정점 100개**, `county-vineyards.mjs` **카운티 연결 23개**, `us-vineyard-locations.mjs` **전체 202개 API / 연결 171·미연결 31** 통과. 기존 geometry 보존·canonical 클릭·KO/EN·모바일·새로고침 포함. PC/모바일 캡처도 직접 확인했다.
- 추정점·직접 GPS·카운티 import를 같은 순서로 재실행해 카탈로그/geography SHA-256 동일함을 확인했다. 최초 순서가 달랐을 때는 feature 배열 순서로 geography 파일 해시가 달랐으며, 의미 있는 좌표가 바뀐 것으로 오인하지 않는다. `git diff --check` 통과.
- 이것은 **로컬 데이터와 제품 흐름 검증**이다. 운영 반영·배포·원래 요청 전체 완료의 증거가 아니다. 남은 31개를 미완료로 유지한다.


## 사용자 지침 변경 후 Google Maps 조사

2026-10-20 사용자가 Google Maps 사용을 명시적으로 허용했다. `AGENTS.md`의 기존 전면 금지도 같은 지시에 맞춰 갱신했다. 당시에는 앞의 171개 연결에 Google Maps를 소급 출처로 붙이지 않고, 아래 **2개에 새 Google Maps 근거**를 사용했다. 이후 기존 추정점 100개 재검토는 다음 절에 별도 기록했다. [31개 조사 대장](us-vineyard-google-maps-2026-10-20.json).

- 허용 직전 미연결 **31개 전부를 Google Maps UI에서 실제 검색**했다. 정확한 이름의 밭 장소를 찾은 것은 McCrea·Bodega Thieriot 2개다. 그 밖의 검색에서는 와이너리·시음장·다른 밭·광고가 반환되어 새 밭 좌표로 사용하지 않았다. 이는 해당 검색에서 검증된 밭 장소를 확보하지 못했다는 뜻이지, Google 전체에 절대 정보가 없다는 주장이나 전체 작업 완료가 아니다.
- **McCrea Vineyard, 참고 ±250m**: Google Maps의 개별 ‘포도 농장’ 장소에 Kistler 공식 사이트가 연결되어 있고 Glen Ellen으로 표시된다. 생산자 공식 설명의 Sonoma Mountain 동쪽 비탈 및 공개 카운티의 포도 재배 필지와 대조했다. 좌표 `[-122.533067, 38.3364793]`는 장소 URL의 `!3d/!4d` 값이며 화면 중심 `@` 값이 아니다.
- **Bodega Thieriot Vineyard, 참고 ±500m**: 정확한 이름의 개별 농장 표식을 Senses의 같은 이름 밭 설명 및 공개 카운티의 포도 재배 필지와 대조했다. B.A. Thieriot나 Littorai 와이너리와 구분했다. 공개 필지 29.7에이커는 생산자가 말하는 전체 농장 90에이커와 같다고 주장하지 않는다. 농장 표식이 실제 9에이커 식재 열 내부나 정확한 소유 경계를 보증하지 않는다. 좌표 `[-122.9286154, 38.3671048]` 역시 장소 좌표이며 넓은 검색 화면 중심과 다르다.
- 두 점의 geography 출처·위치 방식은 `google-maps`로 남겼다. 이를 공식 소유자 GPS나 기존 지도 정합점으로 둔갑시키지 않는다. 지도 `≈`, Google Maps 출처 링크, 한영 상세 설명과 참고 오차를 제공하며 ODbL로 오표기하지 않는다.
- 반증 예: Starling Crossing 검색은 **Sterling Vineyards**, Fog Break 검색은 **Fog Crest**, 원래 Nelligan Road Kistler 밭 검색은 **Trenton Roadhouse 시음장**, Pellet Ranch 검색은 **1241 Adams Street 사무소/방문 장소**를 반환했다. 검색 결과의 존재만으로 같은 밭이라고 판단하면 잘못된 위치가 된다. CIX·Lauren·Silver Eagle은 지리 범위를 좁혀 다시 검색해도 각각 다른 밭·와이너리 결과로, 검증된 새 좌표를 확보하지 못했다.

현재 **173/202개 연결·29개 미완료**, 원래 66개 중 **37개 연결**이다. Google Maps에서 찾은 두 곳도 측량 GPS·식재/소유 경계가 아닌 제3자 장소 대표점이다. 운영 미배포.

### Google Maps 반영 후 실제 검증

- 웹 production build 및 Vitest **24개 파일·122개 테스트 통과**. 기존 Vite의 확장자/JSON import 안내 경고는 남지만 빌드는 성공했다.
- Google 출처/위치 방식 보존·유사 도메인 및 일반 검색 URL 거부를 포함한 관련 Go `Vineyard` 테스트와 `go vet ./internal/server`, 새 서버 바이너리 빌드 통과. 관련 Python 단위검사 **7개 통과**.
- 최신 빌드·새 바이너리·새 콘텐츠의 로컬 `127.0.0.1:18097`에서 `google-vineyards.mjs` 통과: Google 두 점의 **장소 좌표/화면 중심 구분**, API·지도 클릭·Google 출처 표시·참고 오차·ODbL 오표기 방지·KO/EN·모바일·새로고침 확인. PC/모바일 캡처를 직접 확인했다.
- `us-vineyard-locations.mjs`: 전체 **202개 API·173개 연결/29개 미연결**, 원래 geography 보존 및 사용자 흐름 통과. `unlocated-vineyards.mjs`: 원래 66개 중 **37개 새 연결 전체** 검색·지도 렌더링·점 클릭, 한영·모바일·새로고침 통과.
- 세 import를 동일 순서로 반복 실행하여 카탈로그/좌표 파일 해시 동일 확인, `git diff --check` 통과. 커밋·push·운영 배포는 하지 않았다.

## 기존 추정 대표점 100개 Google Maps 재검토 (최신)

미연결 29개와 별개인 **기존 물리적 추정점 100개 전부를 Google Maps UI에서 검색**했다. 이름·주소·생산자 링크·AVA와 기존 근거를 대조했으며, 사용자는 개별 밭 장소를 확인하지 못하면 **기존 출처·추정 표시 유지**를 명시했다. [100개 항목별 전후·검색 결과·처리 대장](us-vineyard-google-recheck-2026-10-20.json).

- **10개 대표점 수정**: 개별 밭 장소 좌표를 반영했다. 모두 여전히 추정 대표점이며 참고 ±500m는 측정된 정확도가 아니다. Google 장소 표식이 실제 식재 중앙·측량 GPS·소유 경계라는 뜻도 아니다. URL의 장소 `!3d/!4d`를 사용했으며 화면 중심 `@`는 쓰지 않았다.
- **9개 동일 부지 대조, 원래 점 유지**: Cappella, Madrona Ranch, Durell, Bracken, Temperance Hill, Lewman, Arcus, Knudsen, Tsai. Google 점이 기존 참고 범위 안에 있으며, 식재 구역을 고른 기존 점을 입구·건물 장소점으로 이동시키지 않았다. 기존 출처·참고 오차는 그대로다. Google의 Capella 표기를 그대로 가져오지 않고 생산자 공식 표기인 Cappella를 유지한다. Durell 대조는 Dunstan 구역에 한정된다.
- **81개 추가 확정 없이 유지**: 검색에서 개별 밭 위치를 확정하지 못했거나 충돌이 남았다. 검색을 했다는 사실을 Google 위치 검증 완료로 계산하지 않는다. Jessie 등 Cristom의 서로 다른 블록 5개를 같은 와이너리 점에 합치지 않았다.
- Drake Estate, X Novo, Bella Vida의 Google 장소는 바다 위 좌표를 반환해 기각했다. Trailside의 Taplin Road 브랜드 장소와 기존 Conn Creek/Silverado 필드 근거, Aegrina의 Google 11000 Handley와 LIVE 근거는 위치 충돌이 남아 원래 추정점을 유지했다. Aegrina는 공개 카운티에서 서로 다른 필지로 확인됐으나 필지 소유자 이름만으로 밭 정체성을 확정하지 않았다.

| 밭 | 대표점 이동 거리 | 이전 참고 범위 | 새 참고 범위 |
|---|---:|---:|---:|
| Blue Slide Ridge | 약 2,579m | ±2,000m | ±500m |
| Charles Ranch | 약 1,246m | ±2,000m | ±500m |
| Three Sisters Vineyard | 약 1,569m | ±2,000m | ±500m |
| Wild Thyme Vineyard | 약 2,836m | ±2,000m | ±500m |
| Charles Heintz Vineyard | 약 757m | ±1,500m | ±500m |
| Latchkey Vineyard | 약 302m | ±1,250m | ±500m |
| Ridgecrest Vineyard | 약 497m | ±500m | ±500m |
| La Spirale Vineyard | 약 483m | ±500m | ±500m |
| Koosah Vineyard | 약 544m | ±250m | ±500m |
| Seven Springs Vineyard | 약 523m | ±250m | ±500m |

**전체 연결 수는 173/202, 미연결 29로 변하지 않았다.** 물리적 추정점 102개는 지도·공공 자료 정합 90개와 Google 장소점 12개(기존 2개+이번 수정 10개)다. Google 재검토 100개가 모두 실측·정밀 확인됐다는 주장이 아니다. 이번 작업은 생산자·새 밭 목록 확장이나 운영 배포를 포함하지 않는다.

### 기존 100개 재검토 반영 후 실제 검증

- 관련 Python 단위검사 **8개 통과**: 등록점 3개·소유자 직접 GPS 1개·카운티 연결 3개·이번 재검토 대장 보존/분류 일치 1개. 유지한 90개는 원본과 동일하고 수정한 10개는 전후 대장과 일치하는지 검사했다.
- `go test ./internal/server -run Vineyard -count=1`, `go vet ./internal/server`, 새 서버 바이너리 빌드 통과. 등록점→소유자 GPS→카운티 import를 연속 재실행해 두 콘텐츠 파일 해시가 같음을 확인했다.
- 최신 콘텐츠·새 바이너리를 제공하는 로컬 `127.0.0.1:18098`에서 `google-vineyards.mjs` **Google 대표점 12개**, `registered-vineyards.mjs` **추정 대표점 API 102개**, `us-vineyard-locations.mjs` **전체 202개 API / 173연결·29미연결** 통과. 대표점 좌표·참고 범위·Google 링크·지도 직접 클릭·한영 상세·모바일·새로고침을 검사하고 PC/모바일 캡처를 직접 확인했다.
- Koosah 등 기존 OSM 참고 출처가 남은 항목은 그 출처의 ODbL 표기를 보존한다. Google만 근거인 항목에 ODbL을 자동 붙이지 않는지와 구분해 검사했다. Google 좌표를 ODbL 자료로 주장하지 않는다.
- 이번에는 화면 구현을 바꾸지 않았으며, 앞 절의 웹 빌드/전체 Vitest 결과는 이전 실행 기록이다. 이번 변경 후 전체 웹 테스트를 새로 실행한 것으로 보고하지 않는다. `git diff --check` 통과. 운영 미배포.

## 남은 29개 후속: 2개 추정 연결, 27개 미확인 (최신)

이전 절의 173/202·29개 미연결 snapshot 이후의 작업이다. [29개 항목별 대장](us-vineyard-unlocated-29-2026-10-20.json). 기존 100개 재검토와 별개이며, 운영 미배포다.

- **Amber Ridge Vineyard, 참고 ±250m**: [매매 중개자의 실제 거래 기록](https://www.rereader.com/pages/frankdarien-significant-sales)이 밭 이름과 1870 Amber Ridge Way, 31에이커를 명시한다. 같은 주소의 Sonoma 공공 GIS 필지 `066-200-033`은 30.8에이커의 포도밭으로 등록되어 있다. [연방 농장 구인 기록](https://seasonaljobs.dol.gov/jobs/H-300-24092-845966)도 그 주소에서 포도밭 작업을 확인한다. Far Niente의 Starr Road 인근 설명과 대조하고, 공공 GIS 대표 좌표가 USGS 영상의 식재 구역 안에 있음을 확인했다. 주소만 지오코딩해 건물에 점을 찍지 않았으며 지적 경계를 밭 경계로 가져오지도 않았다.
- **Powder House, 참고 ±250m, 추정 식별**: [생산자 설명](https://www.aubertwines.com/vineyards/powderhouse/)의 구도심 Forestville 밭을 [K&L에 재수록된 Wine Advocate의 고등학교 맞은편 8에이커 설명](https://shop.klwines.com/auctions/bidding/1907772)과 대조했다. Sonoma 공공 GIS의 `083-152-038`(7070 Covey Road)은 8.52에이커의 포도밭으로, El Molino High School의 Covey Road 맞은편 식재 구역이다. USGS 영상과 필지를 대조해 대표점을 연결했다. **생산자가 해당 APN을 직접 선언한 자료나 측량 GPS는 확보하지 못했다.** 여러 위치 단서로 대조한 추정 대표점이지, 공식 소유권·정확한 재배 구획을 확정한 것이 아니다. Google Maps의 학교 위치는 주변 대조용으로만 사용했고 학교나 시음장 좌표를 밭 위치로 쓰지 않았다.

그 결과 현재 **175/202개 연결(경계/등록 구역 60·대표점 115), 27개 위치 미확인**이다. 물리적 추정점은 104개(기존 지도·공공 자료 대조 92·Google 장소점 12)이며 같은 밭 별칭 1개도 연결되어 있다. 원래 미연결 66개 중 39개를 연결했다.

남은 27개는 이름·AVA·도로·생산자 주소만으로 연결하지 않았다. Park Avenue는 현재 생산자가 Chardonnay와 Pinot의 별도 위치를 설명하므로 같은 이름만으로 합치지 않는다. Dutton Ranch는 여러 밭의 집합으로 Kistler가 사용한 구획이 필요하다. 다른 항목은 이름이 붙은 공식 지리 자료 또는 공개 필지와의 직접 식별 근거가 아직 부족하다. 추가 검색이나 산지 주변 영상만 살핀 것을 연결 완료로 집계하지 않는다.

### 29개 후속 반영 후 실제 검증

- 관련 Python 단위검사 **9개 통과**: 등록점3·소유자 직접 GPS1·카운티3·기존100개 재검토 보존1·이번29개 처리/미연결 보존1. Go `Vineyard` 관련 테스트도 통과했다.
- 두 공공 GIS 좌표가 해당 필지 안에 들어가는지 확인했다. 등록점→소유자 GPS→카운티 import 재실행 후 두 콘텐츠 파일의 해시가 같았다.
- 새 콘텐츠를 로드한 로컬 `127.0.0.1:18099`에서 `registered-vineyards.mjs` **104개 추정점 API 및 새 두 점 직접 클릭·출처·참고 범위**, `unlocated-vineyards.mjs` **원래66개 중39개 연결·27개 미확인**, `us-vineyard-locations.mjs` **전체202개 중175개 연결·27개 미확인** 통과. 공통 상세의 KO/EN·모바일·새로고침 회귀를 검사했다. 새 두 점의 실제 지도 캡처를 직접 확인했다.
- 이번 변경은 데이터·검사·기록이며 화면 구현·배포는 하지 않았다. 전체 웹 빌드·Vitest를 이번 작업에서 다시 실행한 것은 아니다. `git diff --check` 통과.

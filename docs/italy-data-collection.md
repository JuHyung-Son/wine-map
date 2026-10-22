# 이탈리아 데이터 수집·반영 대장

확인일: 2026-10-22. 로컬 작업이며 커밋·배포 승인은 포함하지 않는다.

## 범위와 완료 기준

사용자가 지정한 순서: 표현 조사 → 구조 구현 → 공통 지도 수집·반영 → 산지별 상세지도·3D·생산자·뀌베·밭 병렬 수집 → 취합·반영. 4단계는 선행 실행한다.

**대표 생산자 6곳·와인 8개는 완료 기준이 아니다.** 사용자의 수십~수백 개 규모 지시에 따라 다음 수집 목표로 확대했다. 목표 숫자는 실제 수집 결과가 아니며, 중복·빈티지·디렉터리 회원을 이용해 부풀리지 않는다.

| 담당 범위 | 수집 목표 | 제외·분리 기준 |
|---|---|---|
| Barolo / Barbaresco | 공식 MGA 전수, 생산자 50곳 이상, 뀌베 100개 이상, 공식 Vigna 명부 | Langhe 협회 전체 회원이 해당 DOCG 생산자라는 뜻은 아님 |
| Chianti Classico | 공식 회원 목록, 생산자 50곳 이상, 뀌베 100개 이상, 명명 밭 수십 건, UGA 전수 | UGA·와인명·원료 밭·소유 밭을 별도 기록 |
| Etna | 판본별 Contrada 전수, 생산자 40곳 이상, 뀌베 80개 이상, 확인된 밭/Contrada 연결 | 133/142 판본 차이와 Calderara 동명 관계는 보류 |
| 공통 지형·지도 | 4산지 탐색 범위 10m DEM 수집·커버리지 검증, 상세 GIS 출처 | 4개 샘플 타일을 전역 수집으로 세지 않음 |

원본 및 수집 스크립트는 `.data/raw/italy/collection/{piemonte,chianti,etna,terrain}/`에 보존했다. 이전 `.tmp/italy-collection`은 이 경로를 가리키는 로컬 symlink다. Main만 공용 코드·콘텐츠를 수정했다. 원본 PDF/HTML/GeoTIFF는 Git·웹 배포물에 넣지 않는다.

## 집계 규칙

- 회원명부, 출처가 있는 생산자, 실제 뀌베, 명명 밭, 법정 지리 단위, 좌표, 폴리곤을 각각 센다.
- 이름 전수 수집을 경계 전수 수집으로 표시하지 않는다.
- 동일 생산자를 원산지별로 복제하지 않고, 와인의 원산지와 생산자 기본 탐색 지역을 분리한다.
- 한 와인의 여러 빈티지를 여러 뀌베로 세지 않는다. 특정 빈티지만 확인한 원료지 설명은 다른 빈티지로 확대하지 않는다.
- 와이너리 좌표는 밭 좌표가 아니며, MGA/Contrada는 개별 소유 필지가 아니다.
- 앱 반영 건수와 조사 후보 건수를 분리한다. URL·확인일·출처 종류·관계 근거 없는 항목은 앱에 넣지 않는다.

## 공통 지도: 실제 수집

- Natural Earth 공식 저장소 revision `ca96624a56bd078437bca8184e78163e5039ad19`의 Admin 1에서 이탈리아 110개 province를 명시된 `region` 필드로 묶었다.
- 결과: 행정 참고 지역 20개, 라벨 20개. `web/public/data/italy-context.geojson`. 재현: `uv run scripts/build_italy_context.py`.
- 데이터 원본 SHA-256: `22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5`.
- [Natural Earth 이용 조건](https://www.naturalearthdata.com/about/terms-of-use/): public domain. 1:10m 소축척 행정 참고용이며 DOC/DOCG/밭 경계가 아니다. 출처와 `approx: true`를 유지한다.
- ISTAT 2026 공식 경계는 실제 다운로드 HTTP 403이어서 수집 완료로 표시하지 않았다.
- 공통 OSM 일반 지도는 현재 화면 요청만 사용한다. 미리 받기·오프라인 수집 대상이 아니다.

## 상세 지도와 지형의 확인된 한계

- Toscana 공식 Chianti Classico 생산구역 polygon(CC BY 4.0): 2011·2023 규정 제3조 경계 서술 2,419자 정규화 일치 확인 후 반영. 행정 영역 전체가 개별 재배 적격 필지라는 뜻은 아니다. UGA 11개 중 공식 행정 GIS와 법령으로 정확히 구성 가능한 5개만 반영했다.
- 협회 MGA/UGA/Contrada 지도의 열람 가능성과 경계 재배포 권한은 별개다. 재사용 조건이 불명확한 지도 이미지를 벡터로 재작성하지 않는다.
- 웹 3D는 수집한 TINITALY 1.1 10m 원본의 완전한 타일 1,519개를 사용한다(z10–14, 256px, 156,198,437 bytes). 개요·수집 범위 밖·NoData를 포함한 타일은 별도로 출처를 표시한 Mapzen Terrarium을 사용한다. 부분 타일을 0m로 채우거나 바다로 간주하지 않는다.
- 기존 서버 DEM은 Lambert-93 및 int16 데시미터 기반이라 이탈리아 단면·경사 분석용으로 재사용하지 않는다. Etna 고도 범위와 좌표계 문제를 별도로 해결하기 전 분석 기능은 꺼 둔다.

## 최종 수집·로컬 반영 실수치

| 자료 | 확보 | 로컬 앱 반영 | 한계 |
|---|---:|---:|---|
| 생산자 | 공식 협회·상품 자료 | **626곳** | 회원명부만 확인된 생산자는 뀌베를 추론하지 않음 |
| 뀌베 | 최초 수집 + 후속 공식 자료 | **1,274개** | Barolo81·Barbaresco376·Chianti Classico607·Etna68·IGT121·원산지 미분류21 |
| 지리 명칭 | Barolo181 + Barbaresco66 + UGA11 + Contrada133 | **391개** | Gallaretto/Garretti 분리, Monforte 표기 정정, Marcorino 공식 표기 유지. 경계 개수 아님 |
| 생산시설 위치 | 공식 주소점·GPS·공식 지도 표식 | **433곳** | 호텔·숙소·일반 연락처 제외. 협회 주소점은 실측 GPS가 아님 |
| 명명 밭·구획 | Piemonte 등록95 + Chianti35 + Etna11 | **141개** | 위치·경계 없음. 임의 OSM 필지에 붙이지 않음 |
| 밭–뀌베 관계 | 공식 상품/기술서 | **58건** | 포도 원료 연결, 블렌드·빈티지 한계 유지. 소유 관계 아님 |
| 법정 원산지 GIS | Barolo1 + Barbaresco1 + Chianti Classico1 | **3개** | Piemonte CC BY4.0 공식 생산구역 GIS 및 Toscana 경계 서술 대조 |
| 법정 지리 단위 GIS | UGA5 | **5개** | Castellina·Gaiole·Radda·San Casciano·San Donato in Poggio |
| 코뮌 행정 GIS | Piemonte6 | **6개** | 각 DOCG에서 전부 포함되는 코뮌3개씩. 전체 원산지 경계나 재배 적격 경계로 표시하지 않음 |
| OSM 포도밭 참고면 | 고유7470 | **7470개** | 지적 필지·법정 산지·소유·독립 밭 개수 아님 |
| 공통 행정 지도 | 20행정지역 +20라벨 | **40features** | Natural Earth 소축척 참고용 |
| TINITALY1.1 10m DEM | 4산지 범위 | **3D 타일1,519개** | 재투영·재표본화. 개요/불완전 타일은 Mapzen. 단면·경사 분석 미지원 |

### 후속 검증과 출처

- 키안티 경계: [Regione Toscana 공공 GIS](https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip), [MASAF 규정](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/20089). 비교 원문과 결과는 `chianti/followup/boundary-text-comparison.json`.
- UGA5: [Toscana 행정 GIS](https://www502.regione.toscana.it/geoscopio/download/tematici/ambiti_amministrativi/ambiti_amministrativi.zip)와 규정 부속서3. 법령 정의에 따라 교차/합집합, EPSG3003→4326, 유효성 및 CC 포함 검사. 지도 색은 지리 구분이지 등급이 아니다.
- Piemonte 등록 Vigna95·지적참조616: [공식2026 등록부](https://www.regione.piemonte.it/web/sites/default/files/media/documenti/2026-10/elenco_vigna_regionale_2026_per_dd.pdf). 동일명+코뮌+원산지로 식별. 19개 등록밭의 와인21종 연결만 생산자 원문 대조; 나머지는 소유·생산자 추정 없음.
- Piemonte 전체 DOCG는 별도 CC BY4.0 주정부 자료로 반영했다. OIKOS MGA 벡터는 확보했지만 재배포 허가·CRS 근거가 불완전해 보류. [공식 공개 GIS](https://gis.oikosweb.com/consorziotutela) 열람 가능성은 재배포 허가가 아니다.
- 정사영상: Piemonte 서비스2010(촬영2009–2011), Toscana2021(20cm), 모두 CC BY4.0. 고해상도 화면 요청만 중계. Etna는 기존 Esri World Imagery 고해상도 요청을 사용하며 새 오프라인 아카이브로 취급하지 않음. 출처·촬영 연도는 현재 상태를 보증하지 않음.
- Etna 보호 원산지를 명시한7종과 Terre Siciliane IGT9종 반영. 나머지21종은 상품만 표시하고 원산지를 비워 두며 이유를 표시. LE FONTI 디렉터리의 동명 Toscana 외부 사이트 오매칭은 제외.
- 이름이 비슷한 원료 지역을 단일 밭으로 승격하지 않음. Meleto의 생산지역 기여 관계6건, 불확실한 생산자 별칭2개, 나머지 UGA6개와 Etna 법정 폴리곤은 보류.
- Vietti 공식 GPS 참고점은 MGA와 개별 생산자 구획의 의미를 더 구분해야 하므로 이번 개별 밭 geometry에는 넣지 않음.

### 재현

```sh
python3 scripts/import_italy_content.py
uv run scripts/import_italy_followup.py
uv run scripts/build_piemonte_boundaries.py
uv run scripts/test_italy_followup.py
uv run scripts/build_italy_vineyards.py
uv run scripts/build_italy_context.py
uv run scripts/build_italy_terrain.py
```

각 import report에 입력 SHA-256과 반영 수치를 기록했다. 콘텐츠 importer는 반복 실행 후 결과 SHA-256 동일성 확인. 지도 파일은 `.data/build/us-vineyards/{barolo,barbaresco,chianti-classico,etna}.geojson`이며 기존 bbox API로만 화면 범위를 읽는다. 출처 URL·OSM id/version/time·태그·ODbL·geometry 다운로드 경로를 보존했다. 내비게이션 지역은 최초 수집 box이며 법정 소속 판정이 아니다.

## 검증 상태

- 대표 표본 단계를 끝내고 위 대량 데이터의 로컬 반영을 완료했다. 모든 원본 라벨 시각 대조·법정 경계·명명 밭 연결은 미완료다. 10m DEM은 수집 범위의 완전한 타일에 한해 로컬 3D로 연결했다.
- 원산지·지리 단위·와인 조건 분리 및 관계 검증 테스트 추가. 다른 산지의 MGA/임의 Cru/무출처 연결 거부 확인.
- 전체 `go test ./...`에서 기존 로컬 데이터 관련 pipeline 검사 실패: Bordeaux 42/43, Chablis 8/27, village geometry samples=0. 전체 검사 통과로 보고하지 않는다.

- 최신 웹 build 및 관련 Vitest 31개 검사, Go 원산지/관계/viewport/relay 검사, `go vet ./internal/server ./internal/ign` 통과.
- `italy-content.mjs`: 실제 API의4산지 와인수, 산지→뀌베→산지→생산자, 한국어PC/영어모바일, 출처·넘침, 부르고뉴 선택 중 바롤로 이동→참고면 표시·클릭 통과.
- `italy-map.mjs`: 4산지×2언어×2크기 이동·라벨·상세·배경저장·새로고침 통과. 20지역 개요 검사에서 기존 최소줌7 제한을 발견하여5로 수정 후 재검증.
- `italy.mjs`: 가이드 진입·앵커·원산지/지리/와인규정 분리·언어·키보드 통과.
- `italy-terrain.mjs`: 실제 relay/3D 네 산지 고도변화·60도 기울기·분석/단면 숨김 확인. 지도 화면의 고도값은 과장된 렌더링값이며 원본 측량값으로 쓰지 않는다.
- 인앱 브라우저에서 실제 OSM일반지도와 수집 참고면·이름·범례 직접 확인. 반복 테스트는 OSM 배경을 stub, 실타일 확인은 인앱 화면으로 구분. 캡처 `.tmp/shots/italy-content/live-barolo.png`.
- 전체Go검사는 위 pipeline실패 외에도 기존 전체콘텐츠 반복검사에서 기본10분 timeout(`TestPrioratContentCoverage`) 발생. 따라서 전체Go통과는 아님. `staticcheck`는 PATH 밖 설치본(`/Users/juhyung/go/bin/staticcheck`, v0.4.7)으로 실행했으나 분석기 내부 nil-pointer panic으로 완료하지 못했다.
- 실제 휴대폰, 운영 배포, 법령 전체 최신성·모든 빈티지의 표시 적격성·모든 생산자의 좌표는 미검증. 커밋·push·운영 변경 없음.

## 2026-10-22 화면 적용 후속

- `scripts/build_italy_terrain.py`로 네 원본의 SHA·EPSG:32632·10m·NoData를 확인한 뒤 EPSG:3857/Terrarium으로 변환했다. 원본 Float32를 유지해 Etna 3,000m 이상 고도를 int16 데시미터로 넘치게 만들지 않는다.
- 고유 타일 1,519개 / 156,198,437 bytes. 지역별 집계 Barolo92·Barbaresco43·Chianti763·Etna639는 겹치는 타일을 중복 포함하므로 합계를 고유 개수로 사용하지 않는다. `docs/italy-terrain-import-report.json`에 입력 URL·SHA·가공·인용을 기록했다.
- 256×256 타일 가장자리 바깥 1픽셀까지 유효한 경우만 발행. 상세 타일은 z10–14이며 그보다 낮은 줌·범위 밖·결측 포함 타일은 기존 Mapzen 문맥 지형으로 명시하여 연결한다. 10m는 원본 셀 간격이며 화면의 모든 타일이나 수직 정확도 보장이 아니다.
- 기존 산지 정보 패널에 접을 수 있는 `지형 자료` 설명을 한국어/영어로 추가했다. 지도 출처에는 Tarquini et al. (2023), INGV, TINITALY 버전, CC BY4.0, 좌표 변환 및 Mapzen을 함께 표기했다.
- 실제 실행: Python 변환/결측/음수 및 3,323m 인코딩 테스트, Go 로컬/문맥 분기·잘못된 좌표 거부 테스트, `go vet ./internal/server`, Go 서버 빌드, 웹 build·관련 Vitest12개 통과.
- `italy-terrain.mjs`는 4산지 z13 중앙 타일의 실제 HTTP200 + TINITALY 응답 헤더 + PNG 형식, 지도 요청, 고도변화, 60도 피치, 출처 문구, 모바일390×844, 2D/3D 재전환 및 새로고침을 검사하여 통과했다. 실제 인앱 에트나 3D 화면도 육안 확인했다.
- 새 로컬 서버로 교체하는 동안 첫 브라우저 실행은 연결 거부로 종료했다. 콘텐츠 로딩 완료와 listen 확인 후 최신 실행 파일을 대상으로 재실행해 통과했다. 이전 화면을 성공 근거로 사용하지 않았다.
- 이번 변경 범위의 검증만 수행했다. 위에 기록된 전체Go/staticcheck 실패 상태를 해소했다고 주장하지 않는다. 외부 표고 측량 대조·실제 모바일 기기·수직 기준 확인·법정 경계·단면/경사 분석·운영 배포는 미완료다.
- 추가 육안 검수에서 데스크톱→모바일 폭 변경 시 출처 목록이 넓게 열린 상태로 남는 문제를 발견해, 720px 이하 진입 시 접히도록 기존 정책을 보완했다. 사용자 수동 펼치기는 유지하며 이벤트 해제도 포함했다.
- 마지막 웹 build·Vitest12개 재통과. `italy-terrain-mobile.mjs`로 영어 지형 설명, 좁은 화면에서 출처 영역 높이60px 미만, 출처 재열기, 3D 전환 후 TINITALY 출처 접근을 실제 확인했다. 2D 위성에는 지형 출처가 표시되지 않으므로 TINITALY 표시는 3D 활성화 뒤 assert한다.

## 2026-10-22 법정 경계·밭 연결 후속 검증

위 최신 집계(626생산자/1,274뀌베/433시설 위치/141명명밭·구획/58원료밭 연결)를 실제 API·생성 콘텐츠와 대조했다. 미분류21와인의 원산지 공란 사유는 밭을 연결한 뒤에도 유지한다. 단일 밭·블렌드를 구분하며 행정 경계6개를 DOCG 전체 경계로 승격하지 않았다.

- `uv run scripts/test_italy_followup.py`: 2검사 통과. 5UGA 유효성·Chianti 경계 내부 포함, 6코뮌 자료 의미, ID/와인/밭 연결/위치 제외 정책 검사.
- importer 단독 재실행 후 3콘텐츠 SHA 동일. 별도 임시 디렉터리에서 base importer→followup importer 재현 후 생산자·밭 레코드가 현재 결과와 동일함을 확인.
- `go test ./internal/ign ./internal/server -run 'TestExternalMaps|TestItaly|TestItalian|TestOrigin' -count=1` 및 `go vet ./internal/ign ./internal/server` 통과. 실제 서버 시작 때 전체 콘텐츠 관계 검증도 통과.
- 웹 build + Vitest **31파일/164검사 통과**. WMS 고정 endpoint query 유지와 범위/줌 거부 검사 포함. 재사용 중인 서버를 새 실행 파일로 교체하고 `127.0.0.1:8090` listening 확인 후 브라우저 검증.
- `italy-content.mjs`: 4산지의 실제 목록 수, 원산지→와인→원산지→생산자, 한국어PC/영어모바일, 선택 지역과 무관한 포도밭 요청·클릭 통과.
- `italy-followup.mjs`: 실제 Piemonte/Toscana 정사영상 응답, 행정 경계·UGA 렌더링, Radda 클릭, IGT Toscana가 Chianti Classico로 열리지 않는 독립 원산지 상세, Vigna Borgese↔와인, 영어모바일의 출처·미확인 위치 설명·넘침 검사 통과.
- `italy-map.mjs`: 4산지×한/영×PC/모바일 이동·선택·닫기·일반지도 선택 유지·새로고침 통과(OSM 타일은 자동검사에서 stub). 생산자/코뮌 라벨 증가로 Barolo 원산지명이 가려지는 회귀를 실제 확인하여 라벨 우선순위를 수정한 뒤 재검증했다.
- 실제 인앱 화면을 최신 빌드로 새로고침하여 키안티 경계·UGA·생산자 표시 확인. 캡처 `.tmp/shots/italy-followup/`; 원본 위성의 전역 색상은 변경하지 않았다.
- 리뷰에서 발견한 LE FONTI 동명 사이트 오연결, cellar/tasting 시설 누락, 밭 연결 시 미분류 설명 소실을 수정했다.
- 위의 기존 전체Go/staticcheck 실패는 해결한 것으로 보고하지 않는다. 실제 모바일 기기, 전체 법정경계, 개별 밭 geometry, 운영 배포는 미완료. Jev 보조는 offline skipped이며 검증 성공으로 세지 않았다. 커밋·push·운영 변경 없음.


## 2026-10-22 중복 범례 수정 및 Piemonte 전체 DOCG 반영

- 같은 화면의 Barolo/Barbaresco가 각각 추가하던 동일 행정 범례를 공통 의미(제목·설명·형상)별로 합쳤다. 다른 산지를 숨기지 않으며 보이는 DOCG 색만 한 범례에 모은다. 행정 범례의 오해 가능한 “3개”를 제거하고 부분 포함 코뮌 생략을 명시했다.
- [Piemonte 공식 메타데이터](https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67): CC BY4.0, 개정2025-10-14, 1:10,000. 규정의 생산구역 설명을 공공 지도·지적 자료와 대조하고 각 보호협회 검수를 거쳤다는 lineage를 확인했다.
- [원본 ZIP](https://www.datigeo-piem-download.it/direct/Geoportale/RegionePiemonte/AGRICOLTURA/Aree_vini_DOC_DOCG/aree_produzione_vini.zip)을 `.data/raw/italy/piemonte-boundaries/aree_produzione_vini.zip`에 수집한 뒤 새 빌더를 실행한다. PRJ로 EPSG32632 확인, EPSG4326 변환. 단순화·좌표 추정·다른 데이터의 경계 복사는 하지 않았다.
- Barolo 70.8521km²(1,916꼭짓점), Barbaresco 39.9323km²(2,788꼭짓점). 전체 지리적 생산구역이며, 그 안의 모든 땅이 재배 적격 포도밭이라는 뜻은 아니다. `.data` 원본 SHA와 범위·가공은 `docs/piemonte-boundaries-import-report.json`.
- 두 전체 DOCG 면/경계와 기존6코뮌 행정 경계를 별도 스타일·범례로 표시. 산지 선택과 독립적으로 렌더링하며 클릭해 기존 산지 설명·뀌베로 진입한다. 한/영 문구 반영.
- **MGA 세부 경계는 미완료**: 협회 공식 홈페이지→OIKOS 연결과 공개 열람은 확인했지만 재배포 허가를 찾지 못했다. 2010 GU 부속서와 현행 MASAF 규정도 추가 조사했으나 지적도면·부분필지·도로 경계 설명을 전체 좌표로 자동 복원할 근거는 부족했다. `DOCG∩코뮌` 결과를 검증된 MGA로 바꾸지 않았다. 해결 조건은 재사용 허가와 원본 CRS 확인 또는 재사용 가능한 공식 MGA 벡터 확보다.
- 새 빌더 반복 실행 시 카탈로그와 두 GeoJSON SHA 동일. Python3검사, Go 원산지 검사, 웹 build 및31파일166검사 통과. 브라우저 결과는 아래 최종 검증에 별도 기록한다. 운영 배포·커밋·push 없음.

### 최종 로컬 검증

- `piemonte-boundaries.mjs`: 두 DOCG 면과 두 행정 경계가 같은 viewport에 실제 렌더링되는지 먼저 확인하고, 공통 행정 범례1개·두 DOCG 색상 범례1개를 assert. 실제 생산구역 클릭→설명(MGA/DOCG)→닫기→Chianti 이동→새로고침 통과. 한국어PC/영어모바일. 모바일은 기존 정책대로 상시 범례가 숨겨지므로 DOM 중복과 지도·상세 흐름을 별도로 검사했다.
- 모바일 최초 진입에서 전체 타일의 idle을 기다리는 동안 출처가 화면 절반을 가리는 문제를 육안 발견했다. 출처 접기를 첫 render와 최초 설정 시점으로 앞당겨 수정. `piemonte-boundaries.mjs`에서 초기 출처 높이60px 미만, 기존 `italy-terrain-mobile.mjs`에서 resize·수동 재열기·3D 전환을 검사해 통과했다.
- 마지막 웹 build와31파일166검사 통과. `italy-map.mjs` 4산지×2언어×PC/모바일의 라벨·산지이동·상세·닫기·일반지도 설정 및 새로고침 보존 통과(OSM 배경은 해당 자동검사에서만 stub).
- 실제 인앱 브라우저 새로고침 후 바롤로 선택, 실정사영상/생산구역/개별 재배 참고면/분리 범례 직접 확인. 캡처 `.tmp/shots/piemonte-boundaries/live-ko.png`와 PC/mobile 회귀 캡처.
- `git diff --check` 통과. Jev 완료 근거 대조는 offline skipped이며 성공 검증으로 계산하지 않았다. 기존 전체Go/staticcheck 실패·실제 휴대폰·운영 배포는 이번에 검증/해결하지 않았다.

## 2026-10-22 — Vigna 등록 필지 연결

- 국세청 Agenzia delle Entrate의 CC BY 4.0 지적도를 확보했다. 공식 다운로드: <https://www.agenziaentrate.gov.it/portale/download-massivo-cartografia-catastale>, 라이선스 근거: WFS GetCapabilities `Fees` (원문 `.data/raw/italy/cadastre/capabilities.xml`). Piemonte 전체 ZIP에서 Cuneo `CN.zip`만 HTTP Range로 수집하고 10개 코뮌의 GML을 읽었다.
- **2026-10 Vigna 명칭 등록부 95곳 / 필지 참조 616건을 모두 대조**했다. 이름이나 거리 대신 `코뮌 cadastral code + section + sheet + parcel`을 정확히 조인했다. 국세청 좌표는 EPSG:6706의 위도·경도 순서이며, 출력은 EPSG:4326의 경도·위도 순서다. 내부 링과 다중 면을 보존했다.
- **92곳 위치 연결 / 77곳의 참조 전부 일치 / 580건 연결 / 고유 필지 569개**. 11건은 여러 Vigna에서 중복 참조하므로 개별 소유권으로 해석하지 않는다. 15곳은 일부 필지만 연결했고 3곳은 위치를 비워 두었다. **36건 미일치**의 정확한 ID는 `docs/piemonte-vigna-import-report.json`에 전부 남겼다.
- 지적도 스냅샷은 **2026-09-22**로 명칭 등록부보다 앞선다. 누락을 필지 부존재로 단정하거나 유사 번호·인접 필지로 대신하지 않았다. live WFS의 `RESOURCEID` 조회는 알려진 정상 필지에도 InvalidFormat을 반환하므로 미일치의 반증으로 쓰지 않았다.
- 표시 의미: **Vigna 등록부가 참조한 지적필지**. 식재 범위·밭 전체·MGA 경계·DOCG 재배 적격성·소유권이 아니다. 일반 OSM 포도 재배 구역과 별도 색상/범례를 사용하고, 상세 패널에 스냅샷 시점·부분 연결·CC BY 4.0·내려받기를 제공한다. 기존 Vigna↔뀌베 관계는 유지했다.
- 재생성: `uv run scripts/build_piemonte_vigna.py` (`import_italy_followup.py` 이후). 원본 CN.zip과 구조화 등록부가 필요하며 네트워크·운영 변경은 없다. SHA-256 및 코뮌별 원본 시각을 보고서에 보존했다. 같은 입력으로 두 번 실행한 3개 산출물의 SHA-256 일치를 확인했다.
- MGA 전체 247개 명칭, 남은 6개 Chianti UGA, Etna Contrada 경계는 별개의 미완료 항목이다. 협회 지도는 재배포 조건이 확인되지 않아 공개용 벡터로 복사하지 않았고, 법령의 부분 필지·도로·수계 정의를 행정 경계로 대체하지 않았다. Etna 공개 지적도/CTR를 찾았다는 사실도 Contrada 경계를 완성했다는 뜻이 아니다. 사용 허가 문의 발송은 사용자 답변 대기이며 아직 외부 연락하지 않았다.
- 실제 검증: 웹 build + Vitest **31파일/167개**, Python Vigna **2개** 및 follow-up **3개**, 관련 Go 서버 테스트, `go vet ./internal/server`, 서버 빌드·전체 content 시작 검증 통과. 최신 서버에서 `piemonte-vigna.mjs`, `italy-followup.mjs`, `piemonte-boundaries.mjs`, `italy-terrain-mobile.mjs` 통과. KO 데스크톱/EN 모바일에서 선택 전 경계·이름, 상세·뀌베·출처·다운로드, 산지 이동·재진입·새로고침, 행정 범례 단일 표시, 3D·출처 재열기를 직접 assert했다.
- 처음 follow-up 검사에서 뀌베 비동기 응답 전에 개수를 검사하는 문제가 드러나 목록 출현을 기다린 뒤 직접 assert하도록 수정했다. 빈 목록을 통과시키는 fallback은 없다. 지적도 기준일 문구 변경 후 서버도 재기동하여 새 콘텐츠/번역을 대상으로 재검증했다.
- 데스크톱의 긴 출처 목록이 범례를 가리는 문제도 처음에는 접힌 출처 버튼으로 표시하도록 수정했다. 출처 링크는 삭제하지 않았으며 클릭하면 전체 표기를 다시 볼 수 있다. 실제 사용자 IAB 탭도 최신 빌드로 새로고침하고 Vigna Borgese 검색·위치·상세를 확인했다. 캡처: `.tmp/shots/piemonte-vigna/`.
- 전체 Go suite/staticcheck의 기존 실패는 이 변경의 통과로 바꾸어 보고하지 않는다. 이번 검증은 변경 관련 범위다. Jev offline은 `skipped`로 실제 검증 근거에 포함하지 않았다. 커밋·push·운영 배포·외부 문의 발송 없음.

## 2026-10-22 — MGA·UGA·Contrada 참고 경계 추가 반영

아래는 앞선 ‘MGA/6 UGA 미반영’ 상태를 대체하는 최신 상태다. 사용자의 추가 지시에 따라 공개 열람 자료도 **로컬 참고 경계**로 연결했다. 공개 열람을 개방 라이선스·공식 측량·운영 배포 허가로 바꾸어 해석하지 않는다.

| 종류 | 이번 로컬 지도 반영 | 남은 범위 |
| --- | --- | --- |
| Barolo MGA | 170개 명칭의 협회 GIS 면·라벨 | 11개 `del comune di` MGA의 명시적 벡터 없음. 행정 경계로 대신하지 않음 |
| Barbaresco MGA | 66개 명칭의 협회 GIS 면·라벨 | 정확도·재사용 조건 독립 확인 필요 |
| Chianti Classico UGA | 11개 모두: 기존 GIS 5개 + 도식 지도 지리보정 참고 면 6개 | 추가 6개는 법정 정밀 경계 아님 |
| Etna Contrada | 공식 규정 원문 133개, 제3자 재구성 참고 면 7개 | 126개 면 미연결. 불완전한 재구성 26개는 제외 |

### 출처와 가공

- **MGA 236개**: 협회가 연결한 OIKOS 공개 GIS의 Barolo 186개·Barbaresco 75개 원본 조각을 정확한 명칭으로 묶었다. 유일한 명칭 대응 예외는 `Mariondino o Monriondino`의 동일한 앞 두 별칭이며 원문 전체를 보존했다. MapDefinition의 UTM32N/WGS84 타원체와 투영 매개변수를 검증했다. FeatureSource의 CRS가 명시되지 않고 뷰어의 EPSG25832 override와 구분이 필요하므로 모두 `approx: true` 참고 경계다. 별도 공식 DOCG 생산구역과의 면적 불일치(Barolo 약0.09%, Barbaresco 약0.28%)를 보존하고 임의로 잘라내지 않았다. 출처·원본 SHA·가공 근거: `docs/piemonte-mga-import-report.json`.
- **Chianti 추가 6개**: [협회 UGA 페이지](https://www.chianticlassico.com/territorio/uga/)의 SVG 면과 라벨 연결선을 확인했다. 기존 5개 GIS 구역을 기준으로 affine 보정하되, 이는 독립 측량 검증이 아니다. 기준 면과 IoU 97% 초과, 최대 경계 차이 500m 미만을 검사했다. 도식 일반화 때문에 실제와 수백 미터 차이가 날 수 있음을 상세에 표시한다. 기존 5개 GIS 원본은 변경하지 않았다. `docs/chianti-uga-reference-report.json`.
- **Etna 7개**: [Orazio Campoli 공개 데이터](https://oraziocampoli.com/wp-content/uploads/oc-maps/sicily-sicilia/etna-doc-crus.json)의 `partial:false`, `bounds_used == bounds_total` 항목만 채택했다. 이는 원저자의 처리량 지표이지 법적 정확도 증명이 아니다. Dafara Galluzzo, Malpasso, Mantramurata, Muganazzi, Rampante, Sciambro, Verzella를 모두 **secondary / approx**로 표시한다. sheet/context 면은 Contrada로 넣지 않았다. 26개 불완전 면은 보고서에 사유를 기록했다. Etna DOC 외곽의 고도 띠 기반 추정 면도 도로·계곡·용암류 조건을 생략하므로 채택하지 않았다. `docs/etna-reference-import-report.json`.
- **Etna 규정 원문 133개**: [2023-02-28 규정 부속서](https://thewinesofetna.com/wp-content/uploads/2023/03/DOC_ETNA___Disciplinare_28_02_23.pdf)의 코뮌+명칭으로 대조했다. 99개는 경계 설명, 34개는 명칭만 있으며 원문을 접을 수 있는 상세 섹션에 제공한다. 규정 텍스트만 있는 항목에 임의 좌표를 추가하지 않았다.
- 좌표 반올림으로 생긴 영면적 링 오류만 면적 변화 한계 내에서 보정하고 보고서에 남겼다. 명칭·소유권을 근거 없이 연결하지 않았다. 3종 새 자료의 라이선스는 `not-specified`로 명시하며 출처와 재사용 조건 미확인 안내를 제공한다.

### 화면·재현

- 지역 선택과 무관하게 지도 위치·줌에 따라 면·경계·이름을 표시한다. 참고 경계 이름에는 `≈`를 붙인다. MGA는 품질 등급이 아닌 지리 명칭이며, Vigna 지적필지·일반 재배 구역·행정 경계·DOCG 생산구역과 별도 색상과 설명으로 구분한다.
- 보이는 지리 명칭을 클릭하면 아래 포도밭 면 대신 해당 MGA/UGA/Contrada 상세를 연다. 이름 없는 면 클릭은 더 상세한 포도밭 선택을 우선한다. 한국어/영어 설명·규정 원문·출처를 함께 연결했다.
- 재생성은 기존 base/follow-up import 및 DOCG/Vigna builder 이후 아래 순서다. 원본은 각 스크립트의 `.data/raw` 입력 경로를 따른다.

```sh
uv run scripts/build_piemonte_mga.py
uv run scripts/build_chianti_uga_reference.py
uv run scripts/build_etna_reference.py
uv run scripts/test_italy_reference.py
```

- 세 빌더 재실행 후 카탈로그·세 GeoJSON·세 보고서 **7개 산출물 SHA-256 동일** 확인. 전체 236+11+7면의 유효성·ID·범위·label 포함·출처·한계, 133개 원문, 11개 미연결 municipal MGA, 26개 제외 항목을 자동 검사했다.

### 이번 추가 반영의 실제 검증 결과

- 웹 build·Vitest **31파일/167검사**, Python reference **2검사**·follow-up **3검사**, Go 관련 원산지/등록필지 검사·`go vet ./internal/server`·서버 빌드 통과. 최신 실행 파일로 실제 `127.0.0.1:8090` 서버를 교체하고 전체 content 로딩 완료를 확인했다.
- `italy-reference.mjs` 통과: Cannubi·Asili·Panzano·Malpasso에서 선택 전 면/이름, 실제 라벨 클릭→상세, 참고 경계 안내, Chianti 오차 안내, Etna 규정 원문, 지역 선택과 독립적인 이동, 새로고침, KO 데스크톱·EN 모바일의 번역/넘침/런타임 오류를 검사했다. 최초 고정 줌 검사에서는 생산자 이름 충돌로 Cannubi 이름이 보이지 않았다. 정상 탐색처럼 **선택 전에 실제 라벨 위치로 단계 확대**한 뒤 최대줌16에서도 이름이 없으면 실패하도록 검사하며, 빈값·선택 강제·데이터 stub으로 통과시키지 않았다.
- `piemonte-vigna.mjs` 재통과: 기존 Vigna 면/이름·클릭·뀌베·지적필지 출처/다운로드·타 산지 이동·새로고침. MGA 라벨 우선 선택 변경이 개별 Vigna 선택을 깨지 않는 것을 확인했다.
- `piemonte-boundaries.mjs` 재통과: 두 DOCG와 행정 경계가 동시에 보이는 화면에서도 행정 범례1개, 생산구역 범례1개, 클릭·닫기·이동·새로고침, KO PC/EN 모바일 확인.
- 실제 사용자 인앱 탭을 최신 빌드로 새로고침한 뒤 바롤로 선택→확대로 실정사영상·MGA·Vigna·생산자·분리 범례를 육안 확인했다. 캡처: `.tmp/shots/italy-reference/live-ko.png`, 네 지역의 한/영 지도·상세 캡처도 같은 디렉터리.
- `git diff --check` 통과. Jev 보조는 offline `skipped`로 실행 검증에 포함하지 않았다. 위에 기록된 기존 전체 Go/staticcheck 실패를 해결했다고 주장하지 않는다. 모든 미연결 면·법적 적격성·소유권·실제 휴대폰·재배포 조건·운영 배포는 이 검증 범위 밖이며, 커밋·push·외부 연락·운영 변경은 하지 않았다.

## 2026-10-22 — 남은 municipal MGA / Etna 후속 조사

### Barolo: 11개 코뮌의 생산구역 문맥 연결

- MASAF 2026-07-31 문서 제3조의 11개 코뮌과 제8조의 `del comune di` 11개 명칭을 대조했다. 제8조 원문의 `Manforte`는 제3조의 Monforte와 대조하되 기존 안정 ID를 바꾸지 않았다. municipal MGA의 별도 법정 벡터를 확인한 것은 아니다.
- **공식 BDTRE 코뮌 × 공식 DOCG 생산구역** 교집합을 11개 `context_boundary`로 연결했다. 기존 `boundary:null`을 유지하여 정식 MGA 경계와 혼동하지 않도록 데이터 계약을 분리했다. 상세에는 확인된 범위와 법정 경계 미확인을 명시한다. 낮은 줌에서는 `≈ del comune di … · Comune · DOCG`, 줌12 이상에서는 세부 MGA/밭을 표시한다.
- 원본: BDTRE WFS `comune` 11개 / EPSG32632, 2026-02-17 개정 메타데이터, CC BY4.0. 원본 GML·요청 URL은 `.data/raw/italy/piemonte-municipal/`. 이름과 정확한 도형으로 조인하고 OIKOS의 잘못된 Roddi 코드(F961)·일부 Cherasco 형상은 쓰지 않았다.
- **중요 원본 충돌 발견:** 공식 DOCG7085.20797ha 중 11개 코뮌 밖92.12289ha(1.3002%). BDTRE Alba를 별도로 조회해 대조하니90.05665ha가 Alba이며, 최대89.88954ha 조각 전부가 Alba다. 해당 중심은 OIKOS DOCG/MGA/코뮌에도 포함되지 않는다. 단순 반올림·코드 오류로 취급하지 않았다. Alba를 12번째 코뮌으로 추가하거나 주변 코뮌으로 채우지 않고, 공식 DOCG 원본도 몰래 잘라내지 않았다. 산지 상세에 충돌 경고를 표시한다.
- 빌더 `uv run scripts/build_piemonte_municipal_context.py`는 `build_piemonte_mga.py` 이후 실행한다. 입력 SHA, 가공 방식, 각 코뮌 면적·제외면적, 미배정 조각, Alba 대조는 `docs/piemonte-municipal-context-report.json`. 교집합 유효성/양쪽 포함, 11개 identity, 비어 있는 정식 경계 보존, 참고면 의미·표시 확대단계 및 Roddi의 DOCG 밖800ha 이상 제외를 자동 검사한다.

### Etna: 공개 원본 추가 조사

- 공식 사이트 미디어·페이지·게시물 및 2022 협회142개 지도와 제작자 발표를 추적했다. 142개 지도는 당시 법정133개+추가예정9개로, 현행133개와 무조건 일대일 대응시키지 않는다.
- [Cottanera 지도 PDF](https://indigenousselections.com/wp-content/uploads/2024/08/Cottanera-Contrade-Map-2-page.pdf) 2쪽에서31개 명칭·벡터 도형을 확인했다. 법정 GIS 원본은 아니며 원형 확대도 경계에서 잘리는 구역이 있다. 원본은 `.data/raw/italy/etna-reference/cottanera-map.pdf`; 지리보정/독립 대조 전에는 법정 경계로 추가하지 않는다.
- 협회 2022 presspack의 마지막 지도는 이미지가 아닌 벡터이나4사면만 표시하며 Contrada 도형은 아니다. Winemag 고해상도 Google Drive 링크2개는404. 2026 인터랙티브 지도 보도는 있었으나 실제 서비스 endpoint는 확인하지 못했다.
- **공공 지적도 실제 조회 성공:** Sicilia `cartografia_catastale/MapServer/8`의 Castiglione C297·sheet23 Polygon 반환. 정확한 키는 COMUNE+SEZIONE+FOGLIO+ALLEGATO+SVILUPPO이며 공백/첨부 구분이 필요하다. AdE WFS도 CP:CadastralZoning, EPSG6706(위도·경도 순서), CC BY4.0 확인했고 C297_002600의2026-09-29 도형이 반환됐다.
- **전체sheet→Contrada 자동 치환 후보0/133:** Castiglione46개는sheet안에 포함된다는 설명에 도로/하천 조건이 추가되고, Trecastagni9/Biancavilla5/Zafferana20은 이름만 열거한다. 지적도 접근 성공을 Contrada 경계 완성으로 보고하지 않는다.

### Etna: 추가 9개 참고면 반영 — 현재 합계 16개

- 위 PDF의 31개 후보 중 **Acquafredda, Mille Cocchita, Arcuria, Santo Spirito, Guardiola, Allegracore, Ciarambella, Feudo, Imbischi** 9개를 추가했다. 기존 7개 형상을 유지하여 총16개이며, 현행133개 중 **117개 면은 아직 연결하지 않았다**. PDF31개 중 나머지22개는 기존 자료 보존·원형 확대도 절단·위치 불일치·독립 대조 미완료 등의 사유를 개별 기록했다.
- PDF2쪽 벡터를 직접 확인하고, Verzella/Muganazzi/Rampante 기존 참고면에 affine 보정했다. 이는 측량 좌표가 아니며 기준점도 secondary이다. 별도 Malpasso 대조 평균42.17m/p95 126.01m/최대190.31m는 잘린 참고면 간 차이이지 실제 경계 정확도가 아니다.
- 첫5개는 규정의 Castiglione 도엽1/3/5/21/36/37/61과 대조했다. 도엽 내 면적비율95.11~99.50%, 조밀하게 샘플링한 최대 이탈32.9~61.1m를 확인했다. **도엽 자체가 Contrada가 아니며**, 도로·하천 조건 전체를 검증한 것이 아니다. 95%/150m 기준은 위치 후보 선별 기준일 뿐 법정 정확도 기준이 아니다.
- Randazzo4개는 Sicilia CTR 공공 지명점 OBJECTID184676/184623/198066/198068을 각각 대조했다. `ALLEGRACORI`(Allegracore), CIARAMBELLA, FEUDO, IMBISCHI 지명점이 대응 면 안에 있음을 확인했다. **지명점 검증은 위치만 뒷받침하며 경계 형상은 검증하지 않는다.** San Teodoro는 공식 지명점이 대응 후보 밖·이웃 Ciarambella 안에 있어 제외했다.
- PDF 원본 SHA-256 `22b9888264c540d11805efa392ed9526279dc7d724d6c034c7121ca51c6f6e52`, parser pdfplumber0.11.9, 도형 index·라벨번호·affine·공공 원본 URL/SHA·채택/제외 근거를 `docs/etna-pdf-reference-report.json`에 보존했다. Arcuria 원본의 작은 자기 교차는 make_valid로 보정했고 면적변화를 보고했다. 이를 단순 좌표 반올림 문제로 설명하지 않는다.
- 모든 추가 면은 **secondary / approx / license:not-specified**다. 지적도 CC BY4.0가 PDF의 재사용권까지 부여하지 않는다. 지도·상세에 생산자 홍보 지도 지리보정, 수십~수백 미터 오차 가능성, 법정 경계·인증·소유권이 아님을 한/영으로 표시한다. 공공 도엽 대조와 공공 지명점 대조는 설명도 분리했다.
- 재생성 순서: `build_etna_reference.py` → `build_etna_pdf_reference.py`; Piemonte는 `build_piemonte_mga.py` → `build_piemonte_municipal_context.py`. 두 추가 빌더 재실행 시 카탈로그·GeoJSON2개·보고서2개 **5개 SHA-256 동일** 확인.

### 후속 반영 검증

- 최신9개 포함 데이터로 Python reference4개·follow-up3개, 관련 Go 원산지/수집 콘텐츠/등록Vigna 검사, `go vet ./internal/server` 통과. 서버를 재기동하여 전체 content 로딩 및 `/api/origins` HTTP200 확인. 최초 브라우저 실행은 서버 로딩 완료 전이라 connection refused로 실패했고, 실제 listen 확인 후 다시 실행했다.
- 웹 build·Vitest31파일/167검사 통과. `italy-reference.mjs`에 Acquafredda(지적 도엽 대조), Allegracore(공공 지명점 대조)를 추가하여 KO 데스크톱/EN 모바일에서 기존4지역과 함께 직접 라벨 클릭·참고 설명·규정 원문·새로고침을 검증했다.
- `municipal-context.mjs` 통과: La Morra 코뮌 참고면 선택 전 이름·직접 클릭·법정MGA와의 구분·줌12 이상 참고면 숨김/세부MGA 유지·새로고침·한/영 확인. 짧게 정리한 범례가 데스크톱에서 잘리지 않는 것을 캡처로 직접 확인했다.
- `piemonte-boundaries.mjs` 통과: 양쪽DOCG·코뮌이 동시에 보일 때 행정범례1개, 생산구역범례1개, 클릭/닫기·다른산지·새로고침. 새 참고면 설명의 Comune 때문에 기존 넓은 문자열 선택자가 중복 매칭되어 행정범례 제목으로 정확히 선택하도록 고쳤다. 생산구역 직접 클릭은 코뮌 참고면 표시 전 줌8.8에서 검증한다.
- 최종 육안 확인 중 산지 정보의 이전 안내를 발견하여 Etna는 일부 Contrada 참고면 제공과 DOC 전체 법정 경계 미연결을 구분하도록 고쳤다. Barolo 원본 충돌 경고는 지도상 DOCG 상세뿐 아니라 일반 산지 정보에도 표시하며 두 언어 정적 렌더링 검사로 확인한다.
- 관련 최종 diff를 검토했고 `git diff --check` 통과. Jev offline 보조는 skipped이며 통과 근거가 아니다. 이전 전체 Go suite/staticcheck 실패를 이번 변경으로 해결했다고 주장하지 않는다. 커밋·push·외부 문의·운영 배포는 하지 않았다.
- 마지막 안내 수정 후 웹 build·Vitest31파일/167검사를 다시 통과했다. 실제 사용자 인앱 탭을 새로고침하여 Barolo 산지 정보의90ha 경고, Etna 산지 정보의 참고면 안내, 명칭 목록→Acquafredda 선택→경계·라벨·한계 설명 표시를 확인했다. 최종 화면: `.tmp/shots/italy-reference/live-etna-final-ko.png`. 앞선 지도 동작 브라우저3개는 형상·상호작용 변경 완료 후 통과했으며, 마지막 변경은 산지 설명 문구/경고 표시로 정적 한·영 검사와 인앱 실제 경로를 확인했다.

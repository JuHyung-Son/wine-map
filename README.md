# wine-map

부르고뉴·보르도·론 와인 산지 및 샴파뉴 지적 필지 지도. Go 데이터 파이프라인·서버 + MapLibre 웹.

## 영상 콘텐츠 제작

WineGIS 위성·3D 지도 기반 쇼츠의 제작 절차와 승인된 룩앤필은 [미디어 제작 가이드](docs/media/README.md)에 정리했다.

- [제작 파이프라인](docs/media/pipeline.md): 대본·시안 승인, WineGIS 촬영 기능으로 실시간 MP4 저장, 내레이션, FFmpeg 편집, 검증·전달.
- [룩앤필 v1](docs/media/look-and-feel.md) / [디자인 토큰](docs/media/design-tokens.json): 색상·타이포·병 카드·비교 엔딩 규격.
- [꼬슈 듀리 에피소드 기록](docs/media/coche-dury.episode.json): 세 뀌베 구성과 제작·출처·검증 한계.

제작은 로컬 반자동 방식이다. Instagram API 게시는 [게시 절차](docs/instagram-publishing.md)와 [OAuth 설정](docs/instagram-oauth.md)을 따른다. 저장소에는 제작 기록만 보관한다. 기록에 언급된 영상·중간 렌더·`.tmp` 파일은 로컬 산출물이며 Git에 포함하지 않는다.

## 언어 지원

- 프랑스어·이탈리아어·스페인어·영어·일본어·한국어(전환기 표시 순서): 유효한 URL `?lang=fr|it|es|en|ja|ko`, 저장한 선택, 브라우저 언어(`Accept-Language`), 최초 접속 국가(한국·일본) 순으로 결정하고 모두 해당하지 않으면 영어로 시작한다. `/fr` 같은 언어 경로는 `/?lang=fr`로 이동한다. 전환 시 지도와 선택 항목을 유지한다.
- `web/src/locale.ts`가 언어 상태와 표시 문자열 번역을 담당한다. `web/src/locales/en.json`은 한국어 원문을 키로 쓰며, `ko.json`은 기존 영어 주의사항을 한국어로 제공한다. API 원본·출처 URL·프랑스어 고유명사·지도 ID는 변경하지 않는다.
- 숫자·이름을 포함한 서버 설명은 `{0}`, `{1}` 자리표시자 메시지로 번역한다. 원문 설명을 변경하면 해당 번역과 회귀 테스트도 함께 수정한다. 새 언어는 카탈로그를 추가하고 `web/src/locale.ts`의 `LANGUAGES`·`loaders`와 `internal/server/locale.go`의 `siteLanguages`에 등록한다. `web/src/localeParity.test.ts`가 언어별 키·자리표시자·링크 누락을 검사한다.
- UI뿐 아니라 마을·역사·어원·투어·와인 주의사항의 번역을 유지한다. 외부 수집 양식은 동일하며 새 콘텐츠의 검수 과정에 번역을 포함한다. 누락된 원문을 감추지 않으며 번역 누락 검사를 통과하기 전에는 영어 지원 완료로 취급하지 않는다.
- `npm test`는 콘텐츠 번역 누락과 언어 선택·설명 치환을 검사한다. 언어 E2E는 저장소 루트에서 최신 웹 빌드를 사용하는 로컬 Go 서버를 띄운 뒤 `CHROME=… npm --prefix web run test:e2e:language -- http://127.0.0.1:8090`로 실행한다. 13개 산지의 대표 지도·탐색·검색·상세를 한·영·일과 데스크톱·모바일에서 검사하고, 최초 접속 국가·선택 복원·안내 페이지·공유 링크·배경 전환을 함께 확인한다. 개별 시나리오는 `web/scripts/language-suite.mjs`에서 확인할 수 있다.
- 전체 산지 조합은 배경 래스터만 대체하고 실제 벡터 라벨·글꼴·API를 검사한다. 아틀라스↔위성 전환은 별도 보르도·론 시나리오에서 실제 배경 소스로 확인한다.

## 기능 지도와 검증

사용자에게 보이는 기능·경로·산지는 [기능 지도](docs/feature-map.md)와 [feature-map.json](docs/feature-map.json)에 있다. 산지나 안내 경로가 지도에서 빠지면 검사가 실패한다.

```sh
npm --prefix web run check:features
npm --prefix web run verify
npm --prefix web run verify -- --base http://127.0.0.1:8090
```

`check:features`는 브라우저 없이 산지 설정·좌표·슬러그·제목·meta description·canonical·Open Graph·사이트맵을 본다. CI의 Web 단계 다음에서도 실행한다. `verify`는 기본으로 `https://winegis.com`을 기능 지도대로 열고, 콘솔 오류와 지도 로드 오류를 확인한 뒤 스크린샷을 `artifacts/verify/`에 남긴다. 이 폴더는 Git에 넣지 않는다. `--video`는 같은 폴더에 `walkthrough.webm`을 만든다. 로컬로 돌릴 때는 빌드된 `web/dist`를 서빙하는 Go 서버를 대상으로 한다.

## 공유 링크와 보관함

- 상세 패널의 저장·링크 복사는 밭/산지·샤토·생산자·와인에 공통으로 제공한다. 공유 URL은 `kind`·`id`·`lang`과 지도 중심/줌/방향/기울기(`view`), 3D 지형 여부(`terrain`)를 담는다. 즐겨찾기·최근 기록은 URL에 넣지 않는다.
- ☰ 메뉴의 보관함은 `winegis.library.v1` localStorage에 저장한다. 즐겨찾기는 수동 추가/해제, 최근 본 항목은 중복 없이 최신 30개이며 전체 삭제할 수 있다. 로그인·서버 저장·기기 간 동기화는 없다.
- 브라우저 저장소가 차단되면 현재 화면에서만 유지한다고 안내한다. 클립보드가 차단되면 복사용 링크 입력칸을 제공한다. 삭제된 항목이나 잘못된 링크는 열기 오류를 표시한다.
- `CHROME=… node web/scripts/library.mjs`: 대상/카메라/언어 복원, 개인정보 분리, 저장 유지, 최근 기록 삭제, 모바일, 차단된 저장소·클립보드 검증.

## 데이터 파이프라인

원본(`.data/raw`, git 제외):

- INAO 「Délimitation parcellaire des AOC viticoles」 shapefile — data.gouv.fr, Licence Ouverte
- IGN RGE ALTI 5 m ASC (D021·D071·D089) — data.geopf.fr, Licence Ouverte 2.0
- 지적도 lieux-dits (`raw/cadastre/lieux_dits-{21,71,89}.json.gz`, 약 19만 개) — cadastre.data.gouv.fr Etalab(PCI), Licence Ouverte 2.0
- 하천·수면 (`raw/hydro`, D021·D071·D089 + D033) — IGN BD TOPO WFS `cours_d_eau`·`surface_hydrographique`·`plan_d_eau`, Licence Ouverte 2.0 (`scripts/fetch_wfs.py`)
- 지질 BD Charm-50 (`raw/geol/{021,071,089,033}`) — BRGM 직접 다운로드(신청 폼 불필요), Etalab 2.0. 출처 BRGM과 갱신일 표기. DBF는 latin-1, 범례 `NOTATION`·`DESCR` 21: 62종·71: 178종·89: 104종·33: 126종
- 보르도 AOC — 같은 INAO 파일(지롱드 명칭 36개)
- 보르도 등급 샤토 (`raw/bordeaux/chateaux.json`, 191곳: 1855 메독 61·소테른 27, 생테밀리옹 2022 85+자진 탈퇴 4, 그라브 14) — 이름·등급은 fr.wikipedia 목록(사실만 사용), 좌표 `coord_src`: Wikidata P625(CC0) 126, IGN BD TOPO 지명(Licence Ouverte) 39, BAN 주소 지오코딩(샤토 공식 주소, Licence Ouverte) 16, 샤토 공식 사이트 GPS 1, OpenStreetMap(ODbL) 3(Barde-Haut·Laniote·Rochebelle, 대체 출처 없음), 미확인 6(+Mangot 좌표는 산지 밖이라 빌드에서 버림). 2026-12-07: 미확인이던 Clos Saint-Julien과 버려진 Mangot은 공식 주소 번지를 BAN으로 지오코딩해 `content/bordeaux-chateau-coords.json`(주소·출처 기록, 빌드가 `chateaux.json` 좌표를 대체)에 넣었다 — BAN 18, IGN 38, 미확인 5(Balestard La Tonnelle·La Commanderie·La Fleur Morange·Montlisse·Clos de l'Oratoire는 공식 주소가 번지 없는 지명이라 BAN·SIRENE으로 확인하지 못해 핀 없음). 등급 명단은 INAO 2022 공식 목록·GCC 1855·Pessac-Léognan 목록과 대조해 일치를 확인했다. OSM 3곳 때문에 '© OpenStreetMap contributors' 표기와 이 좌표 파일의 ODbL 공개가 필요하다. Google Maps 좌표는 약관상 쓰지 않는다. 수집: `scripts/fetch_chateaux.py` -> `resolve_chateaux.py` -> `resolve_chateaux_osm.py` -> `apply_chateau_coords.py`(수작업 조사 결과 반영, 근거는 `coord_evidence`)

```sh
export TMPDIR="$PWD/.tmp"
go run ./cmd/pipeline dem     # ASC -> .data/build/dem/*.bin (int16 dm, 부서 경계 타일 병합)
go run ./cmd/pipeline build   # -> .data/build/{climats.json,climats.pmtiles,terrain.pmtiles}
go run ./cmd/pipeline analysis # dem -> .data/build/{slope,aspect}.pmtiles (경사·향 레이어, 16코어에서 약 20분)
go test ./...                 # 빌드 결과 검증 포함 (결과 없으면 skip)
go run ./cmd/pipeline extras  # 원본을 준비한 뒤 실행. -only로 단계 선택
```

산출물:

- `climats.json` — 클리마 870개(INAO 843 + 샤블리 1er 추정 27): 등급·마을·지역·별칭·면적·고도·경사·향·중심점·bbox
- `climats.pmtiles` — 벡터 z5–14, 레이어 `aoc`(면, `id` `g`=등급 0–3 `s`=정렬키), `outline`(공유 변 제거한 경계), `label`(점, `n` 이름)
- `terrain.pmtiles` — Terrarium PNG 512px, z5–11 전역 + z12–13 마을급 이상 주변
- `slope.pmtiles`·`aspect.pmtiles` — 경사 6단계·향 8방위 PNG 256px, z10–16. 5 m DEM이 있는 도 중 지도의 `ANALYSIS_BOUNDS` 안쪽만. 없으면 로컬에서 두 레이어만 비어 보인다
- `lieuxdits.json`/`.pmtiles` — 마을급 이상 구역에 20% 이상 걸친 지적도 lieu-dit 3,075개: 주 소속(`main`, 10 m 격자 겹침 비율 `overlaps`), 같은 이름 INAO 클리마(`climat`), 지형 통계, 지질 상위 3. 레이어 `ld`·`ld_line`·`ld_label`(`g` 등급, `c` 클리마 일치), z11–14
- `geology.json`/`.pmtiles` — BD Charm-50 범례(`legend`: 원문·암상 `lith`·한국어 `ko`·색), 클리마별 지질 상위 3(`climats`). 레이어 `geol`(`n` 범례, `k` 암상, `c` 색), z10–14. 1:5만 지표 지질이라 붕적층이 기반암을 덮은 곳은 붕적층으로 나온다
- `hydro.pmtiles` — `river`(`n` 이름, `i` 중요도 1–6), `water`(수면 0.1 ha 이상), z6–14
- `bordeaux.json`/`.pmtiles` — 지롱드 명칭 42개(`tier` 0 광역·1 지구·2 코뮌, 광역 Bordeaux는 타일 크기 때문에 그리지 않음), 등급 샤토 191곳(`aoc` 소속, 범위 밖 좌표는 `rejected:`로 버림). 레이어 `bx`·`bx_line`·`bx_label`, z5–14
- `bordeaux-terrain.pmtiles` — [IGN RGE ALTI 5 m](https://www.data.gouv.fr/datasets/rge-alti-r/) 지롱드(D033) 지표 고도를 가공한 별도 3D 타일. Terrarium PNG 512px, z5–11 개요 + z12–13 AOC 주변. 경계 밖·결측 픽셀은 표시 연속성을 위해 보간하므로 실측으로 해석하지 않는다. AOC별 고도 통계·경사/향 레이어·단면은 제공하지 않는다.

INAO 데이터는 참고용이다(공식 경계는 INAO 도면). 화면에 출처와 갱신일을 표기한다.

### 보르도 3D 지형

원본은 IGN Géoplateforme의 D033 5 m ASC 배포본(2021-04-19, Lambert-93/IGN69, Licence Ouverte 2.0)이다. 배포일은 측량일이 아니다. 보르도 DEM 변환은 기존 부르고뉴·론 DEM과 분리한다.

```sh
mkdir -p .tmp .data/raw/dem/bordeaux-asc/D033
export TMPDIR="$PWD/.tmp"
name=RGEALTI_2-0_5M_ASC_LAMB93-IGN69_D033_2021-04-19
archive=".data/raw/dem/$name.7z"
curl -fL --retry 2 "https://data.geopf.fr/telechargement/download/RGEALTI/$name/$name.7z" -o "$archive"
7zz e -y "$archive" '*.asc' -r -o.data/raw/dem/bordeaux-asc/D033
go run ./cmd/pipeline dem -src .data/raw/dem/bordeaux-asc -out .data/raw/dem/bordeaux-bin
go run ./cmd/pipeline extras -only bordeaux-terrain  # 기존 bordeaux.json 필요(없으면 -only bordeaux 먼저)
CHROME=… node web/scripts/bordeaux-ui.mjs http://127.0.0.1:8090 .tmp/shots  # 최신 웹 빌드·로컬 서버 사용
```

웹은 `/tiles/bordeaux-terrain/{z}/{x}/{y}.png`를 사용한다. 운영 반영은 별도 승인 후 신규 지도 데이터 → 코드 순서로 한다.

### 프랑스 통합 지형 (`france-terrain-unified.pmtiles`)

프랑스 전 산지의 3D와 음영이 쓰는 하나의 지형이다. z5–11은 전국을 이음매 없이 덮는 Mapzen(유럽은 EU-DEM), z12–13은 포도밭 주변의 IGN RGE ALTI 5 m다. 상세 타일이 끝나는 가장자리는 개요 지형으로 서서히 바뀐다.

산지별 IGN 아카이브의 z5–11은 쓰지 않는다. 산지마다 자기 데파르트망 밖을 보간으로 채워서, 다른 산지의 타일과 나란히 놓으면 높이가 최대 760 m 어긋나고 음영에 타일 경계선이 보인다.

```sh
go run ./cmd/great-southern-terrain france-base          # Mapzen 24,016개, 중단해도 이어받음
go run ./cmd/france-terrain-unified -detail <IGN z12–13이 든 아카이브> -out .data/build/france-terrain-unified.next.pmtiles
```

- `-detail`에는 현재 `france-terrain-unified.pmtiles`를 그대로 줄 수 있다. 개요와 높이가 다르면서 굴곡이 거의 없는 상세 타일은 보간값이므로 버린다. Mapzen 자체도 경도 0°의 양옆 한 칸이 밀려 있어 그 두 칸은 다시 잇는다.
- 모든 이웃 타일의 경계를 검사해 하나라도 끊기면 결과를 남기지 않고 실패한다. 바다는 0 m다.
- `france-base-terrain.pmtiles`는 중간 산출물이라 올리지 않는다.

## 직접 편집 콘텐츠 (`content/`, 저장소에 포함)

사실만 옮기고 항목마다 출처 URL을 남긴다. 서버가 시작할 때 읽고(`-content`), 존재하지 않는 클리마 id를 가리키면 시작하지 않는다.

- `producers.json` — 생산자와 뀌베. 모든 산지가 같은 형식을 쓴다. 현재 생산자 1,419곳(프랑스 420·미국 999), 뀌베 9,836개(2026-10-20 로컬). 미국은 나파·소노마·윌래밋 명부의 468곳에 6,061종·309곳에 대표 좌표를 연결했으며 전체 완성은 아니다. [검증·남은 범위](docs/us-producer-enrichment-2026-10-20.md).
  - 생산자: `id`, `region`(burgundy | bordeaux | rhone | champagne | napa | sonoma | willamette), `kind`(domaine | chateau | maison | winery), `name`, `ko`(선택), `search_aliases`(선택, 확인한 생산자 축약명; 검색 전용이며 라벨 해석에는 사용하지 않음), `village`(셀러 코뮌), `estate`(생산자 자체가 장소일 때, 예: `chateau:ch-chateau-lafite-rothschild`), `site`, `sources`, `accessed`, 셀러 좌표, `wines`
  - 뀌베: `id`(전체에서 유일), `name`, `ko`, `role`(grand_vin | second | third, 보르도 샤토용), `colour`(rouge | blanc | rose), `style`(sweet | sparkling), `grapes`(생산자가 공개한 식재 품종), `appellation`(라벨의 AOC·클리마), `vineyards`(포도가 나오는 밭, 2곳 이상이면 블렌드), `monopole`, `source_url`, `note`
  - `produced`(선택, 부르고뉴): 생산자가 BIVB 명부의 "Liste des appellations produites par le domaine"에 올린 아펠라시옹·색. `{source_url, accessed, items:[{label, colour, place?}]}`이며 `label`은 원문 그대로, `place`는 INAO 색인의 한 장소와 정확히 일치할 때만 단다. 뀌베·빈티지·현재 판매·밭 소유가 아니다. 뀌베가 없는 생산자에만 넣는다. 생성은 `python3 scripts/import_burgundy_produced.py --pages <BIVB 페이지 캐시> --accessed <날짜> --apply`, 결과·미연결 명칭은 `docs/burgundy-produced-appellations-2026-11-30.json`(2026-11-30: 1,060곳·9,641개, 장소 연결 9,522개).
  - 부르고뉴 `/api/producer/{id}`는 `village_places`(셀러 코뮌 이름과 같은 마을 AOC, 없으면 그 코뮌에 밭이 있는 마을 AOC이며 이때 `village_by_commune`), `peers`(같은 코뮌에서 뀌베가 있는 생산자 최대 6곳)를 함께 준다. 뀌베가 없는 생산자 상세는 이 정보로 다음 탐색을 안내한다. `/api/village/{id}`의 도멘 목록은 코뮌 이름의 대소문자·악센트를 무시하고 맞춘다.
  - 장소는 `종류:id` 참조로 적는다: `climat:`(INAO 클리마·AOC), `lieudit:`(지적도 리외디), `bx:`(보르도 AOC), `chateau:`(보르도 등급 샤토), `rh:`(론 AOC·세부 명칭·지적도 리외디). 서버가 시작할 때 모든 참조와 산지 일치를 검사하고, 틀리면 시작하지 않는다. 새 산지는 `internal/server/wines.go`의 `placeRegion`·`resolvePlace`에 장소 종류를 더한다.
  - 서버가 이 참조로 생산자 → 뀌베 → 장소, 장소 → 뀌베 → 생산자를 잇는다: `/api/producer/{id}`, `/api/wine/{id}`(같은 생산자의 다른 뀌베, 같은 밭의 다른 생산자 뀌베), `/api/wines?place=종류:id`. 검색은 생산자 이름, 생산자+뀌베("roumier amoureuses"), 장소 이름과 다른 뀌베 이름("Cuvée de l'Abeille")을 찾는다.
  - `source_type`은 `official` 또는 `secondary`이며 와인 값이 없으면 생산자 값을 따른다. 기존 데이터의 생략값은 공식 출처다. 미쉐린 선정 생산자 177곳의 대조 결과와 미연결 사유는 `docs/michelin-coverage-2026-10-18.json`. 2차 자료(수입사 카탈로그·전문 매체·명단 정리 사이트)를 추가했으며, 와인 `note`에 과거 인터뷰 등 한계를 기록한다. 선정 명단 등록을 전체 와인·소유 필지 수집 완료로 해석하지 않는다.
  - 기존 출처는 생산자 공식 사이트·산지 공식 기관·인증기관 Demeter 자료(2026-10-17~18 열람). 빈티지별 블렌딩 비율은 상시 품종 정보로 일반화하지 않는다. 최초 수집 때 de Vogüé·Coche-Dury·William Fèvre는 공식 사이트를 열 수 없어 Liger-Belair·Clos de Tart·Ponsot로 대체했다. 이후 de Vogüé·Coche-Dury는 2차 자료로 추가했다. Drouhin은 maison으로 분류하며, 개별 와인의 자가 소유 밭 여부를 일괄 추정하지 않는다. Liger-Belair는 후속 조회에서 원문에 광고성 문구 혼입이 발견되어 재검증을 보류했다.
- `owners.json` — 그랑 크뤼와 주요 1er 등 62곳의 모노폴 여부·소유자 수. 도멘 공식 출처는 일부이고 나머지는 위키백과·전문지 등 2차 자료(`sources[].type`). 출처마다 수치가 다르면 `owners_note`·`doubt`에 함께 적었다.
- `chablis-premier-cru.json` — 샤블리 1er 40개 개별 클리마와 대표 명칭, 지적도 lieu-dit 연결을 보존한다. 대표 명칭의 합집합은 유지하고 소속 밭은 별도 경계로 표시한다. INAO 10개 + 지적도 추정 27개로 총 37개를 표시한다. Côte de Fontenay는 지적도 매칭 미확인, Côte des Prés Girots·Côte de Vaubarousse는 1er 교차 면적이 1 ha 미만이어서 경계를 그리지 않는다. 추정은 5 m 격자 교차이며 역사적 지적도 대응표를 사용하므로 법적 경계로 취급하지 않는다. 2026-12-07에 INAO 2026-11-30판 shapefile·IGN WFS(`AOC-VITICOLES:aire_parcellaire`)를 다시 확인했으나 샤블리 1er 명칭 경계는 위 10개뿐이었다. 상세 패널은 추정 경계에 이유를 보이는 안내를 달고 INAO 경계에는 "INAO 공개 경계" 배지를 붙인다.
- `villages.json`(마을 26곳), `tour.json`(그랑 크뤼 38곳: 코트 드 뉘 24·몽라셰군 5·샤블리 7·코르통군 2), `history.json`(사건 8개), `etymology.json`(클리마 이름 유래 35곳) — 한국어 글 `text_ko`와 출처 `sources[]`. 출처는 BIVB(vins-bourgogne.fr)·climats-bourgogne.com(`official`)과 위키백과 등(`secondary`). 화면은 출처 종류에 따라 "공식 자료"·"2차 자료" 배지를 붙인다. 글이 없거나 출처가 없는 항목은 서버가 거부한다.
- `producers.json`의 `address`·`lonlat` — 도멘 공식 사이트(없으면 SIRENE 등록 주소)의 셀러 주소를 BAN(adresse.data.gouv.fr, Licence Ouverte)으로 좌표 변환. `coord_src`가 `ban-street`면 번지가 없어 거리 단위 위치다. Google Maps·OSM은 쓰지 않았다.
- 2026-10-18 수집 범위·보류 항목은 `docs/content-collection-2026-10-18.json`과 `docs/content-review-2026-10-18.json`에 기록했다. 신규 생산자는 셀러 좌표를 추측하지 않고 비워 두었으며, 보르도는 기존 샤토 위치에 연결한다. 모든 생산자의 전체 카탈로그를 확보한 것은 아니다.
- 2026-11-12 로컬 기준: [RVF 공개 프로필을 대조해](docs/bordeaux-rvf-producers-2026-11-12.md) 보르도 주요 8개 산지와 Barsac에 생산자 126곳과 대표 와인 140종을 추가했다. 좌표가 확인된 곳만 기존 샤토 핀에 연결하거나 생산자 핀으로 표시한다.
- 2026-12-13 기준 보르도 생산자 290곳 중 211곳에 좌표가 있다. 기존 33곳에 더해 등급 샤토 핀을 재사용한 135곳과, BAN 또는 OpenStreetMap에서 이름이 맞고 해당 원산지 필지 또는 코뮌 안에 있는 43곳을 넣었다. 거절 78곳과 모호 1곳은 비워 두었다. 기록은 [docs/bordeaux-producer-geocode-report-2026-12-13.json](docs/bordeaux-producer-geocode-report-2026-12-13.json). OSM 좌표는 © OpenStreetMap contributors (ODbL)이다.
- 같은 날 [메독 권역의 Médoc·Haut-Médoc·Moulis·Listrac-Médoc](docs/medoc-rvf-producers-2026-11-12.md)에 RVF 중심으로 생산자 72곳과 대표 레드 와인 72종을 추가했다.
- 만든 방법: 조사 결과를 `.data/scripts/make_content.py`·`make_chablis1er.py`로 한 번 변환했다. 이후에는 이 파일을 직접 고친다.

## 지도 이미지 내보내기 (로컬 구현)

지도 오른쪽 단면도 버튼 위의 이미지 내보내기 버튼에서 현재 지도를 PNG로 저장한다. 제목 없이 자유 비율·현재 화면·16:9·1:1·9:16을 고르고, 영역을 이동하거나 네 모서리를 드래그해 자른다. 터치와 키보드 방향키(Shift: 큰 이동)를 지원한다. 미리보기와 출력 크기를 표시하며, 원래 지도·선택·설정을 변경하지 않는다.

- 현재 WebGL 화면 해상도의 지도만 복사한다. 메뉴·상세 패널·DOM 컨트롤은 포함하지 않는다. 고해상도 재렌더링·비교표 내보내기·설명 붙이기는 미구현이다.
- 출처와 참고용/추정 경계 안내는 출력 비율을 바꾸지 않고 이미지 내부 하단에 다시 그린다. 출처가 이미지 절반 이상을 차지할 만큼 작은 영역은 저장하지 않는다.
- 타일 로딩과 지도 이동 종료를 기다린다(최대 20초). MapLibre 오류가 발생한 세션은 불완전한 지도 저장을 막고 새로고침을 안내한다. 장면 저장/공유와 촬영 모드는 아래 설명을 참고한다.
- 재현: `CHROME=<chrome-headless-shell> node web/scripts/export.mjs http://127.0.0.1:8090`. 결과 PNG와 화면은 `.tmp/shots/export/`.
- 재사용 조건 원문 확인(2026-10-19): [IGN 공개 데이터](https://www.ign.fr/institut/des-donnees-et-logiciels-ouverts-au-service-de-la-nation), [BD ORTHO 메타데이터](https://www.data.gouv.fr/datasets/bd-ortho-r), [BRGM 데이터 조건](https://infoterre.brgm.fr/page/conditions-dutilisation-donnees), [USGS National Map](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map), [OSM 출처 표기](https://www.openstreetmap.org/copyright). 원본 지도 소스의 출처를 유지하며 OSM이 포함되면 인쇄물에서도 읽을 수 있는 저작권 URL을 추가한다. 원본 자료별 갱신일 표기 보강은 별도 확인이 필요하며, 내보낸 이미지의 모든 외부 사용에 대한 포괄적인 권리 보증은 아니다.

## 장면 저장·공유 (로컬 구현)

지도 오른쪽 이미지 버튼 위의 공유 버튼으로 현재 장면의 링크를 복사하거나, 이름을 붙여 이 브라우저에 저장한다. 저장한 장면은 기존 보관함의 **장면** 탭에서 다시 열거나 삭제한다. 다시 열기는 검증된 장면 URL로 이동하는 방식이다.

- 기존 `kind`/`id`/`view`/`lang`/`terrain` 공유 형식을 재사용하고 `scene` 파라미터(v1)에 산지 탐색 상태·배경·레이어·분석 설정을 추가한다. 기존 장소 링크는 그대로 동작한다. 장면 링크는 선택 대상 없이도 사용할 수 있다.
- 저장 이름은 URL에 넣지 않는다. 수신자의 기본 배경·언어를 덮어쓰지 않고, 사용자가 직접 배경이나 언어를 바꿀 때만 기본 설정을 저장한다.
- 로컬 키 `winegis.scenes.v1`에 이름과 검증된 장면 쿼리를 저장한다. 기존 즐겨찾기·최근 기록은 유지한다. 저장/삭제 실패 시 성공으로 표시하지 않으며, 클립보드 거부 시 직접 복사할 링크를 제공한다.
- 기존 공유를 지원하지 않는 선택 객체는 UI에서 안내하고 지도 화면만 저장한다. 다중 비교·단면도 선·열린 패널 배치·데이터 버전 스냅샷·계정 동기화는 저장 대상이 아니다. 화면 비율이 다르면 보이는 영역도 달라질 수 있다.
- 장면 탭은 한 단계 폴더로 정리한다. 기존 장면은 미분류에 보존하며, 폴더 생성·이름 변경·삭제, 장면 이름 변경·다른 폴더/미분류로 이동을 지원한다. 폴더 삭제는 내부 장면 수와 복구 불가 안내 후 함께 삭제한다. 미분류 자체는 삭제할 수 없다.
- 저장 모달에서 폴더를 선택하고, 폴더 안의 ‘현재 화면 저장’은 해당 폴더를 기본값으로 사용한다. 그 외에는 마지막 저장 폴더를 사용한다. 폴더와 장면은 같은 로컬 키에 v2 구조로 한 번에 저장하고, 기존 v1 배열은 첫 성공한 쓰기 때 변환한다. 저장 실패 시 기존 데이터와 화면을 유지한다.
- 폴더 브라우저 검증: `CHROME=… node web/scripts/scene-folders.mjs` (기존 데이터 보존·이동·이름 변경·저장·삭제 취소/실패·새로고침, PC 한국어/모바일 크기 영어). 폴더 공유·계정 동기화는 아직 제공하지 않는다.
- 재현: `CHROME=<chrome-headless-shell> node web/scripts/scenes.mjs http://127.0.0.1:8090`. 단위 검사는 `scenes.test.ts`, 기존 링크 회귀는 `web/scripts/library.mjs`.

## 촬영 재생 (로컬 구현)

저장한 장면으로 촬영하려면 **보관함 → 장면**에서 비어 있지 않은 일반 폴더를 열고 제목 옆 **촬영하기**를 누른다. 지도 도구의 **촬영하기**는 현재 화면에서 시작한다. 이때는 **저장 장면 가져오기**로 장면을 추가할 수 있다.

- 촬영 목록에서 장면 순서를 바꾸거나 삭제해도 보관함 원본은 바뀌지 않는다. 지도를 조정한 뒤 **현재 구도로 반영**을 누르면 촬영 목록의 선택 장면이 바뀐다. **현재 화면 추가**로 새 장면을 만들 수도 있다.
- 재생하면 이전 장면에서 다음 장면의 구도로 이동한다. 도착 장면에서 전환 시간(0–60초)을 정한다. 0초면 즉시 이동한다. 타일 로딩 후 유지 시간(0.1–600초 또는 무제한) 동안 **고정** 또는 **계속 회전**(방향·속도 1–30도/초)을 적용한다.
- 촬영 영역은 현재 화면·자유·16:9·9:16·1:1 중에서 선택한다. 손잡이로 영역을 옮기거나 크기를 바꿀 수 있다. 자유 비율은 가로·세로 직접 입력도 지원한다. **출처 표시**는 미리보기와 저장 영상에 함께 적용한다. 공개 전 필수 출처를 확인한다.
- **미리보기**는 파일을 만들지 않는다. 모든 장면의 유지 시간을 정한 뒤 PC에서는 **MP4 저장**, 휴대폰에서는 **영상 만들기**를 누른다. 앱이 첫 장면부터 실시간 녹화한다. PC는 완성 파일을 내려받고 휴대폰은 **사진 앱에 저장**으로 공유창을 연다. H.264 MP4를 지원하는 브라우저가 필요하다.
- 지도 조작·창 크기 변경·탭 숨김은 미리보기를 일시정지하고, 녹화 중이면 영상 생성을 취소한다. 부분 파일은 저장하지 않는다. Space로 재생/일시정지, Escape로 종료 대화상자를 연다.
- 종료하면 진입 전 카메라·배경·언어·레이어·선택을 복원하고 폴더로 돌아간다. 브라우저 기본 배경/언어는 바꾸지 않는다. 로딩 오류는 중단·안내하며 재시도 시 지도 스타일/소스를 다시 로드한다. 대량 타일 선로딩은 하지 않는다.
- 검증: `filming-edit.mjs`는 영역 이동/크기 변경/해제, 장면 드래그/삭제, 페이지 이동 없는 장면 열기, 진행률과 내려받은 영상 디코딩을 확인한다. 웹 build 및 단위 검사, `web/scripts/filming.mjs`(PC 한국어/모바일 크기 영어: 자르기 크기 유지, 즉시 미리보기, 연속 회전, 사용자 조작 정지, 덮어쓰기, 다음 장면·마지막 유지, 종료 복원), `web/scripts/filming-errors.mjs`(일반 지도/3D/언어 복원, 저장 실패, 지도 오류 주입·재시도, Escape).
- 한계: 실시간 지도이므로 이동 중 새 타일이 늦게 나타날 수 있고 로딩 대기로 실제 길이가 설정 시간보다 길어질 수 있다. 소리·자막·실기기 Safari·운영 배포는 포함하지 않는다. 검증은 대표 부르고뉴 장면이며 모든 산지/선택 대상 조합의 전수 검증은 아니다.

## 서버·웹

SEO: `web/seo.ts`가 빌드 때 홈·소개·가이드·개인정보·이용약관·환불·문의의 초기 HTML 메타 정보와 `sitemap.xml`을 만든다. 안내 페이지 제목·설명은 `web/src/pages/meta.ts`를 화면과 공유한다. Go 서버가 해당 경로에 각 HTML을 제공하고 없는 경로는 404로 응답한다. 페이지 추가 시 `pages/routes.ts`·메타·서버 경로·SEO 검사를 함께 수정한다. 본문은 여전히 React 클라이언트 렌더링이며, 지도 개별 밭·샤토의 검색용 상세 페이지나 서버 렌더링은 포함하지 않는다.

```sh
(cd web && npm ci && npm run build)          # web/dist
go run ./cmd/server                          # http://127.0.0.1:8090 (dist + API + 타일)
(cd web && npm run dev)                      # 개발: :5173, /api·/tiles는 :8090로 프록시
CHROME=<chrome-headless-shell 경로> npm --prefix web run smoke   # 브라우저 스모크 + .tmp/shots 캡처
CHROME=... node web/scripts/perf.mjs                            # 첫 화면 시간 분해(3회)
CHROME=... go test ./internal/server -run TestBuiltSEO -v        # 웹 빌드 후 SEO HTTP·브라우저 검사 (지도 데이터 불필요)
CHROME=... node web/scripts/fps3d.mjs                           # 2D·3D 회전 fps (기본 GPU/Metal, GL=swiftshader로 소프트웨어)
node web/scripts/fetch-glyphs.mjs                                # Source Sans Pro 글리프 → web/public/fonts (OFL)
```

라벨 글꼴: 라틴 글자는 `web/public/fonts`의 Source Sans Pro 글리프(IGN Géoplateforme에서 미러, SIL OFL 1.1)를 자체 서버에서 제공한다. 한글(지역명)은 MapLibre `localIdeographFontFamily`로 사용자 기기 글꼴(Apple SD Gothic Neo, Noto Sans KR, 맑은 고딕)에서 그려 내려받는 글리프가 없다.

API: `/api/climats`(전체 색인, gzip·ETag), `/api/climat/{id}`(상위·하위 포함), `/api/search?q=`,
타일: `/tiles/climats/{z}/{x}/{y}.mvt`(없으면 204), `/tiles/terrain/{z}/{x}/{y}.png`(없는 줌은 상위 타일 확대), `/tiles/{climats|terrain}/tile.json`.
인증 없는 공개 읽기 전용 서버다. 기본 바인드는 127.0.0.1이며 공개 배포 시 앞단 프록시·캐시를 둔다.

배경 지도: 모든 나라가 위성은 Esri World Imagery CDN, 아틀라스는 OpenFreeMap 벡터 타일을 브라우저에서 직접 쓴다. 기준은 `AGENTS.md`의 통합 지도 표준이다. CSP는 `frame-ancestors`만 제한하므로 두 호스트를 막지 않는다.

### 날씨 패널

- `날씨` 알약 버튼(`web/src/components/WeatherPill.tsx`)은 2D·3D 모두에서 쓴다. 지도 중심의 현재 기온을 보여주며, 패널이 닫혀 있어도 `useWeather`로 현재 날씨 한 건을 받는다. 자료가 없거나 패널에서 다른 날짜를 고르면 아이콘과 이름만 보인다. 날씨·바람과 태양 위치·음영을 한 패널에 담는다. 패널은 `Live`로 열리고, 다른 날짜나 절기를 고르면 닫았다 다시 열어도 그 선택을 유지한다. 절기 4일은 연도가 없어 태양 위치만 계산하고, `Live`와 1981-01-01부터 9일 뒤까지의 날짜는 그 시각의 날씨를 함께 보여준다. 고도 자료가 없는 산지에서는 음영 없이 날씨만 표시한다.
- 시간 슬라이더는 현지 태양시다. `web/src/map/sunlight.ts`가 경도와 균시차로 UTC 순간을 구하고, 날씨는 그 순간으로 찾는다. 화면의 현지 시각은 응답의 IANA 시간대로 표시하므로 서머타임도 맞다.
- `GET /api/weather?lat=&lon=&date=YYYY-MM-DD`(`internal/weather`)는 앞뒤 하루까지의 시간별 날씨를 준다. 현재부터 약 9일 뒤까지는 [MET Norway Locationforecast 2.0](https://api.met.no/weatherapi/locationforecast/2.0/documentation), 과거는 [NASA POWER](https://power.larc.nasa.gov/)에서 받는다. 둘 다 키가 필요 없고 상업 이용이 가능한 CC BY 4.0이다([MET 라이선스](https://api.met.no/doc/License), [POWER 등록 정보](https://registry.opendata.aws/nasa-power/)). 화면에 출처를 표기한다.
- 2001-01-02부터는 시간별이고, 1981-01-01~2001-01-01은 하루 평균과 합계만 있다(`resolution`). POWER의 시간별 자료는 2001-01-01 00:00 UTC에 시작하므로, 전날까지 필요한 첫날은 일별로 준다.
- MET는 지난 시각을 주지 않고 POWER는 2~3일 늦는다. 그 사이의 시각은 값과 `source`가 `null`이며, 화면은 다른 날의 날씨로 채우지 않고 아직 자료가 없다고 알린다. POWER의 구름양은 몇 달 더 늦게 들어와 최근 날짜에는 비어 있을 수 있다.
- 눈의 양은 추정이 섞인다. MET는 날씨 기호로, POWER는 강설 자료가 없을 때 기온(0.5°C 이하)으로 비와 눈을 나눈다. 약 2.5일 뒤부터의 예보는 6시간 간격이라 그 사이를 보간한다.
- 서버는 원본 자료를 메모리에 LRU로 캐시한다. MET는 지점마다 `Expires`와 3시간 중 늦은 때까지 두고 `If-Modified-Since`로 갱신한다. POWER는 0.5°×0.625° 격자의 한 달(일별은 한 해) 단위로 24시간, 최근 7일이 든 묶음은 3시간 둔다. [MET 약관](https://api.met.no/doc/TermsOfService)에 따라 `User-Agent`로 서비스를 밝히고, 두 서비스 모두 초당 호출 수를 제한한다. 좌표는 0.1도로 반올림하고 방문자 정보는 보내지 않는다.
- `GET /api/wind`는 고정 격자(0.25~10도, 최대 24점)의 하루치 바람을 같은 자료와 캐시로 준다. 흐름은 격자점 사이를 이어 그린 것이라 골짜기 바람은 나타나지 않는다.
- 날씨를 켜면 비·눈, 바람 흐름, 구름·안개, 태양 음영이 함께 켜진다. 아틀라스에는 구름·안개와 밤 어둠을 덮지 않는다. 따로 끄는 설정은 없다. `prefers-reduced-motion`에서는 비·눈을 그리지 않고 바람은 멈춘 화살표로 보여준다.
- 비와 눈은 등록된 와인 산지에만 내린다(`web/src/map/regionRain.ts`). 화면에 보이는 산지(가까운 순으로 최대 20칸)마다 `/api/weather`를 한 번씩 받아 산지별 강수량으로 세기를 정하므로 브라우저·서버 캐시를 그대로 쓴다. 범위는 산지 설정의 `box`이고 넓은 산지는 2.5도 이하로 나눈다. `catchAll` 산지는 소속 원산지·AVA의 범위를 쓴다. 범위가 겹치면 중심이 더 가까운 산지의 강수량을 따른다. 지도 중심이 속한 칸은 패널과 같은 값을 쓴다.
- 비·눈은 MapLibre 3D 커스텀 레이어(`web/src/map/rainLayer.ts`)다. 빗방울은 바람 격자의 풍향·풍속대로 기울어 떨어지고 `queryTerrainElevation`으로 읽은 지면에서 끝난다. 비가 오는 곳에는 바람 흐름을 그리지 않는다. 기울기와 속도는 화면에서 구별되도록 줄인 표현이며 실제 비율이 아니다. 넓은 지도에서는 크기를 화면 픽셀로, 줌 14.5~16을 지나면서 지면의 미터로 정해 다가갈수록 빗줄기와 물결이 커진다. 실제 빗방울보다는 크게 그린다. 가까이에서는 떨어질 자리의 고도와 경사를 그대로 읽어 물결이 비탈에 눕고, 능선 뒤의 비는 지형에 가려진다. 비는 푸른색의 가는 줄기, 바람은 따뜻한 상아색 띠로 구별한다. 바람 띠의 완만한 굽이(풍향에서 좌우 약 11도)는 표현이고, 평균 방향이 자료의 풍향이다.
- 위성 지도를 기울이면(피치 25~45도 사이에서 나타남) 산지 위에 3D 구름이 뜬다(`web/src/map/cloudLayer.ts`, 계산은 `cloudField.ts`). 비와 같은 산지 칸의 구름양으로 구름 수를, 강수량으로 어두운 정도를 정한다. 흐르는 방향은 풍향 그대로이고 속도는 순서만 유지한 표현이다. 구름 바닥은 `queryTerrainElevation`으로 읽은 지면에서 z12 약 2,000m, z13 1,000m, z16 125m 위다. 가까이 갈수록 낮추지 않으면 카메라가 구름보다 아래로 내려간다. 그림자는 태양 방위·고도에 따라 지형 위에 놓이고, 해가 지면 없다. 흐려도 지도를 읽을 수 있도록 하늘을 다 덮지 않고 이름표는 구름 위에 그린다. 아틀라스와 평면 지도, z9.5 이하에는 그리지 않는다. `prefers-reduced-motion`에서는 멈춰 있다.
- 비·눈과 3D 구름은 지도 캔버스에 그리므로 이미지 내보내기에 들어간다. 바람 흐름과 옅은 구름빛·안개는 별도 요소이며, 이미지와 영상을 만들 때 지도 위에 합성한다.
- 촬영은 장면에 `weather`가 있을 때만 날씨를 보여 준다. 날씨를 켠 지도에서 저장하거나 촬영한 장면에는 그 시각의 날씨가 함께 담긴다. `weather`가 없는 이전 장면은 날씨 없이 촬영한다. 날씨가 도착한 뒤 녹화를 시작하고, 30초 안에 오지 않으면 오류로 끝낸다. 바람 흐름은 지도에서와 같이 카메라가 움직이거나 회전하는 동안 보이지 않는다.
- 비가 내리는 동안에는 매 프레임 `idle`이 발생한다. 지도를 다시 읽는 무거운 작업은 `idle` 대신 `onSettled`(`web/src/map/settled.ts`)를 쓴다.

```sh
go run ./cmd/server
CHROME=/path/to/chrome-headless-shell node web/scripts/weather.mjs http://127.0.0.1:8090 .tmp/weather  # 날씨 응답은 대역 사용
CHROME=/path/to/chrome-headless-shell node web/scripts/weather-pill.mjs http://127.0.0.1:8090 .tmp/pill  # 기온 버튼 배치·6개 언어, 대역 사용
CHROME=/path/to/chrome-headless-shell node web/scripts/wind.mjs http://127.0.0.1:8090 .tmp/wind  # 바람, 대역 사용
CHROME=/path/to/chrome-headless-shell node web/scripts/rain3d.mjs http://127.0.0.1:8090 .tmp/rain3d  # 산지별 3D 비, 실제 과거 날씨 사용(네트워크 필요)
```

## 배포 (AWS 서울, `deploy/`)

개발 환경 없이 운영 하나만 둔다. 확인은 로컬(서버 + 브라우저 스크립트)에서 하고, 테스트는 pull request와 `master` push에서 CI가 자동으로 실행한다. PR의 CI가 통과하면 바로 squash merge하고 최신 `master`의 CI 성공 후 별도 승인 없이 코드 배포 워크플로를 실행한다.

배포 시 새 프로세스는 먼저 포트를 열고 데이터를 읽는다. 소형 서버의 예상 시작 시간은 약 20초다. 이때 들어온 요청은 CloudFront에서 504를 받는 대신 서버의 `Gate`에서 최대 25초 기다린다. 그 안에 준비되지 않으면 서버는 503과 `Retry-After: 2`를 반환한다.

```
사용자 ─ CloudFront(HTTPS, 원본 Cache-Control 따름) ─ EC2 t4g.small :8090 (CloudFront 대역만 허용, SSH 없음·SSM)
                                                      /srv/winemap/{releases,data}
S3 artifacts: releases/<sha>.tar.gz (코드·웹·content), data/<버전>/ (파이프라인 결과 2.3GB)
```

- 인프라: `deploy/terraform` (AWS 프로필 `sonju0427`, state는 로컬). `github_repo`를 정하면 GitHub OIDC 배포 역할이 생긴다. 예시 값은 `JuHyung-Son/wine-map`(`deploy/terraform/terraform.tfvars.example`)이고, 신뢰 `sub`는 immutable subject 형식인 `repo:JuHyung-Son@20140126/wine-map@1476513331:ref:refs/heads/master`다(`github.tf`의 `local.github_sub_prefix`). 이 조건을 반영하는 apply는 소유자가 `plan -out`으로 IAM 변경을 확인한 뒤에 한다. 도메인 `winegis.com`(Route 53 등록, 호스팅 영역은 등록 시 생성된 것을 읽기만 함): ACM 인증서(us-east-1, DNS 검증), apex·www의 A/AAAA 별칭, www의 페이지는 CloudFront Function으로 apex에 301(기본 캐시 동작에만 연결하며 `/api/*`·`/tiles/*`·`/data/*`·`/assets/*`·`/fonts/*`는 제외).
- 코드 배포: `deploy/release.sh`는 깨끗한 `master`에서만 실행한다. 현재 커밋의 서버·웹·content를 빌드해 S3에 올리고 SSM으로 전환하며, 헬스 체크 실패 시 직전 릴리스로 복구한다. 미커밋 우회 배포는 지원하지 않는다. GitHub Actions에서는 `.github/workflows/deploy.yml`을 `workflow_dispatch`로만 실행한다. 대상이 `refs/heads/master`이고 그 커밋의 CI가 성공한 경우에만 `release.sh`로 진행한다. 배포 후 운영 `/api/version`에서 커밋을 대조한다.
- 방문 통계: Google Analytics 4. `web/.env.production`에 `VITE_GA_ID=G-...`(측정 ID, 공개값)를 넣고 빌드하면 켜진다. 운영 호스트(`winegis.com`)의 프로덕션 빌드에서만 동작하고, 로컬에서는 꺼지지만 브라우저 스크립트로 운영에 접속하면 이벤트를 보낸다(`web/src/analytics.ts`). 이벤트: `search`, `select_climat`, `select_feature`, `region_change`, `layer_toggle`, `analysis_layer`, `terrain_3d`, `profile_draw`, `story_open`, `guide_close`, `contact_sent`, `exception`(화면 오류, 페이지당 최대 10건), `web_vitals`·`map_perf`(로딩 성능, [측정 계약](docs/ga-measurement.md)).
- 데이터 배포: 파이프라인을 돌린 뒤 사용자 명시 승인을 받고 깨끗한 `master`에서 `AWS_PROFILE=sonju0427 deploy/upload-data.sh [버전]`. 현재와 직전 데이터만 서버에 남긴다. 첫 배포는 데이터 -> 코드 순서다(데이터가 없으면 서버가 뜨지 않는다).
- 두 스크립트 모두 `WINEMAP_BUCKET`, `WINEMAP_INSTANCE`, `WINEMAP_DISTRIBUTION`(terraform output)이 필요하고, 배포가 끝나면 바뀐 경로만 CloudFront에서 무효화한다. `release.sh`는 `/api/*`만(HTML은 `no-cache`라 매번 서버에 확인한다), `upload-data.sh`는 `/tiles/*`·`/api/*`·`/data/*`를 비운다. 글꼴(`/fonts/*`)·타일 생성 코드(`/tiles/*`, 1일)를 같은 URL에서 바꾼 릴리스는 해당 경로를 직접 무효화한다. 브라우저에 이미 저장된 사본은 무효화되지 않는다.
- OS 보안 업데이트는 dnf-automatic, 서버 장애는 EC2 자동 복구.
- 운영 루트 디스크는 2026-10-21 EC2 교체 없이 100 GiB로 온라인 증설했고 Terraform 기본값도 100이다. 디스크 변경 목적으로 전체 apply하지 않는다.
- 문의: `/contact` 폼 -> `POST /api/contact`(JSON, 내용 2,000자, 같은 IP 시간당 5건·하루 전체 200건, 숨은 필드로 봇 차단, IP는 저장하지 않음) -> 서버 `/srv/winemap/contact`에 파일로 쓰고 1분마다 S3 `contact/`로 옮김(1년 뒤 자동 삭제). S3 사본이 기록 원본이다. 읽기: `AWS_PROFILE=sonju0427 WINEMAP_BUCKET=... deploy/contacts.sh`(새 문의만 출력, `.data/contact-inbox`에 보관). 로컬 서버는 `-contact-dir`(기본 `.data/contact`).
- 문의 메일: `contact_notify_email`을 넣고 apply하면 `contact/*.json` 생성을 Lambda가 받아 `no-reply@winegis.com`에서 운영자에게 일반 텍스트 메일을 보낸다. 답장 주소는 문의의 `reply`가 형식에 맞는 이메일일 때만 Reply-To로 붙는다. 수신 주소는 sensitive 변수이며 저장소, 예시, 클라이언트, 응답에 넣지 않는다. 비어 있으면 SES·Lambda·S3 알림을 만들지 않는다. 고객 온보딩 메일도 같은 경로를 쓰며 받는 사람은 `kind`로 정해진다([결제 후 온보딩](#결제-후-온보딩)). `*.tfvars`는 gitignore다. 운영 적용은 별도 승인이며, 이 저장소의 배포 절차와 같이 plan을 확인한 뒤에만 한다.

  ```sh
  cd deploy/terraform
  # 자리표시자다. 실제 주소로 바꾸고, 파일로 커밋하지 않는다.
  export TF_VAR_contact_notify_email='owner@example.com'
  terraform plan -out contact-notify.tfplan
  terraform apply contact-notify.tfplan
  ```

  첫 apply는 Route 53에 Easy DKIM CNAME, 도메인 검증 TXT, `bounce.winegis.com` MAIL FROM(MX·SPF)을 만들고, 도메인 검증이 끝날 때까지 최대 15분 기다린 뒤 MAIL FROM을 설정한다. SES가 수신 주소로 검증 메일을 보내면 그 링크를 연다. 계정은 샌드박스여도 된다. 수신자가 검증된 한 명이면 프로덕션 액세스 없이 그 주소로 보낼 수 있다. 인스턴스 user data는 바꾸지 않으므로 이 변경만으로 EC2가 교체되지 않아야 한다. plan에 인스턴스 교체가 보이면 apply하지 않는다.
- 서비스 메일함 `support@winegis.com` (`deploy/terraform/support_mail.tf`, 같은 `contact_notify_email`이 있을 때만 생성):
  - 수신: `winegis.com` MX -> SES us-east-1(서울 리전은 SES 수신을 지원하지 않는다) 수신 규칙(스팸·바이러스 검사) -> 비공개 S3 `wine-map-inbound-mail-*`의 `inbound/<SES 메시지 ID>`(1년 뒤 삭제, terraform output `inbound_mail_bucket`) -> Lambda `wine-map-support-forward`가 서울 SES로 운영자에게 전달. 스팸·바이러스 판정이 FAIL이면 전달하지 않고 메시지 ID만 로그에 남긴다(로그 14일).
  - 전달 메일: From `"<보낸 사람 이름 또는 주소> via WineGIS" <support@winegis.com>`, To `support@winegis.com`, Reply-To는 원래 From(원래 Reply-To가 있으면 함께), 제목은 원래 제목. 운영자 주소는 SES `Destinations`(봉투 수신자)로만 쓰이고 전달 메일의 어느 헤더에도 없다. 원문의 From 이름·Reply-To·제목에 운영자 주소가 있으면(운영자가 자기 메일함에서 support@로 보낸 경우 등) 그 주소는 Reply-To에서 빼고 이름·제목에서는 `[hidden]`으로 바꾼다. 첨부한 원문(`original.eml`)은 바꾸지 않는다. 본문 텍스트·HTML을 복사하고 원문 전체를 `original.eml`로 첨부한다(첨부파일·원래 헤더는 그 안에 있다). 원문의 DKIM-Signature·Return-Path·Sender·Message-ID는 바깥 헤더에 쓰지 않는다. SES 발송 한도(10MB)를 넘으면 본문 일부와 S3 위치만 담은 안내를 보낸다. 수신 주소·본문·제목은 로그에 남기지 않는다.
  - 발신: 운영자 Gmail의 "다른 주소에서 메일 보내기"로 support@에서 보낸다. SES SMTP `email-smtp.ap-northeast-2.amazonaws.com:587`(STARTTLS)을 쓰고, IAM 사용자 `wine-map-ses-smtp`(terraform output `ses_smtp_user`)는 `From: support@winegis.com`인 `ses:SendRawEmail`만 허용한다. 액세스 키는 terraform이 만들지 않는다(state에 비밀을 남기지 않기 위해).
  - DNS: apex TXT는 Search Console 값과 `v=spf1 include:amazonses.com ~all`을 한 레코드 세트로 둔다(`domain.tf`의 `apex_txt`). `_dmarc`는 `v=DMARC1; p=none;`(보고 주소 없음). us-east-1 도메인 인증은 그 리전의 Easy DKIM CNAME 세 개로 하므로 서울 리전의 `_amazonses` TXT는 바뀌지 않는다.
  - us-east-1에서는 활성 수신 규칙 세트가 계정당 하나다. apply하면 `wine-map-inbound`가 활성 세트가 된다.

  운영자 절차(운영 변경 승인 후, master에서):

  ```sh
  cd deploy/terraform
  export AWS_PROFILE=sonju0427
  export TF_VAR_contact_notify_email='owner@example.com'   # 자리표시자. 실제 주소는 커밋하지 않는다
  terraform plan -out support-mail.tfplan
  # 기대: 추가 22개, 변경 1개(aws_route53_record.apex_txt에 SPF 추가), 삭제·교체 0개.
  # EC2·CloudFront·기존 SES 리소스가 바뀌거나 교체되면 apply하지 않는다.
  terraform apply support-mail.tfplan
  aws sesv2 get-email-identity --email-identity winegis.com --region us-east-1 \
    --query 'DkimAttributes.Status'   # SUCCESS가 될 때까지 기다린다(보통 수 분~72시간)
  cd ../.. && deploy/ses-smtp-credentials.sh   # ~/.winegis/ses-smtp.txt (600), 비밀은 출력하지 않음
  ```

  `deploy/ses-smtp-credentials.sh`는 사용자에게 액세스 키를 하나 만들고 서울 리전 SMTP 비밀번호를 계산해 파일에만 쓴다. 파일이 이미 있거나 키가 이미 2개면 멈춘다. 교체할 때는 파일을 옮기고 새로 만든 뒤 Gmail 설정을 바꾸고 이전 키를 `aws iam delete-access-key`로 지운다.

  Gmail 설정(운영자 계정): Settings > Accounts and Import(계정 및 가져오기) > Send mail as(다른 주소에서 메일 보내기) > Add another email address > 이름 `WineGIS`, 주소 `support@winegis.com` > SMTP Server `email-smtp.ap-northeast-2.amazonaws.com`, Port `587`, Username·Password는 `~/.winegis/ses-smtp.txt`의 `username`·`password`, "Secured connection using TLS" 선택. Gmail이 support@로 보내는 확인 코드는 위 전달을 거쳐 운영자 메일함에 "Gmail Team via WineGIS"로 온다. 전달 메일의 받는 사람(To)이 `support@winegis.com`이므로, 기본값인 "When replying to a message: Reply from the same address the message was sent to"에서 Gmail은 답장의 보낸 사람을 support@로 고른다. support@를 기본 주소로 바꿀 필요는 없다. 보내기 전에 보낸 사람이 support@인지 한 번 확인한다. 처음에는 외부 주소로 시험 메일을 보내 헤더에 운영자 주소가 없고 DKIM(`d=winegis.com`)·SPF·DMARC가 통과하는지 확인한다.

  사이트에 support@ 주소를 공개하기 전에 개인정보처리방침(`web/src/pages/Privacy.tsx`)에 메일 원문이 us-east-1 S3에 1년 보관된다는 내용을 세 언어로 추가한다.
- 상태 알림 (`deploy/terraform/monitoring.tf`): 이상이 생기거나 복구되면 `contact_notify_email`로 메일을 보낸다. 값이 비어 있으면 메일 구독만 만들지 않고 알람과 점검은 그대로 만든다.
  - 사이트·결제 설정: Lambda `wine-map-health-check`가 5분마다 `/api/version`(200, JSON), `/business`(200), `/api/billing/config`(200, `enabled`가 `true`)를 확인한다. 리다이렉트도 실패로 본다. 5분 구간 2번 연속으로 하나라도 실패하거나 점검 결과가 들어오지 않으면 알린다. 실패한 경로와 이유는 로그 그룹 `/aws/lambda/wine-map-health-check`(14일)에 남는다.
  - EC2: 상태 검사 실패가 2분 이어지거나, CPU 평균 85% 초과가 10분 이어지면 알린다.
  - CloudFront: 5xx 비율 평균 5% 초과가 15분 이어지면 알린다. 이 지표는 us-east-1에만 있어 SNS 주제 `wine-map-alerts`를 서울과 us-east-1에 하나씩 둔다.
  - 비용: 2026-12-22 서울 단가 기준 월 약 $0.20. 이 계정은 다른 프로젝트가 알람 8개를 이미 써서, 추가하는 4개 중 2개가 무료 10개를 넘는다(개당 $0.10). 사용자 지정 지표 1개, Lambda 월 약 8,900회, EventBridge, SNS 메일, 로그는 무료 한도 안이다. 무료 한도가 전혀 없어도 월 $1 미만이다.

  운영자 절차(운영 변경 승인 후, master에서):

  ```sh
  cd deploy/terraform
  export AWS_PROFILE=sonju0427
  export TF_VAR_contact_notify_email='owner@example.com'   # 자리표시자. 실제 주소는 커밋하지 않는다
  terraform plan -out monitoring.tfplan
  # 기대: 추가 15개, 삭제·교체 0개. 변경은 aws_lambda_function.contact_notify 1개까지만 허용한다
  # (#69에서 바뀐 문의 메일 코드의 미적용분. 이미 적용했다면 0개).
  # EC2 교체나 그 밖의 변경·삭제가 하나라도 보이면 apply하지 않는다.
  terraform apply monitoring.tfplan
  ```

  apply 후 AWS가 확인 메일을 리전마다 한 통씩, 모두 두 통 보낸다. 두 통 모두 "Confirm subscription"을 눌러야 한다. 누르기 전에는 해당 리전의 알림이 오지 않는다. 첫 점검 결과가 쌓이기 전에는 `wine-map-health-check` 알람이 잠시 ALARM일 수 있다.

### Paddle 결제 (B2B 구독)

`/business`와 `/{fr,it,es,ja,ko}/business`의 구독 버튼은 Paddle Billing 결제창을 연다. 설정은 서버 환경변수로만 하므로 샌드박스에서 라이브로 바꿀 때 코드를 고치거나 웹을 다시 빌드하지 않는다. 서버는 시작할 때 환경변수를 한 번 읽는다. 값을 바꾸면 서버를 재시작한다.

| 환경변수 | 값 | 공개 여부 |
| --- | --- | --- |
| `PADDLE_ENV` | `sandbox`(기본값) 또는 `production` | 공개 |
| `PADDLE_CLIENT_TOKEN` | Paddle.js 토큰. 샌드박스는 `test_...`, 라이브는 `live_...` | 공개 |
| `PADDLE_PRICE_STANDARD_MONTHLY`, `PADDLE_PRICE_STANDARD_YEARLY` | Winery Standard 가격 ID `pri_...` | 공개 |
| `PADDLE_PRICE_PRO_MONTHLY`, `PADDLE_PRICE_PRO_YEARLY` | Winery Pro 가격 ID `pri_...` | 공개 |
| `PADDLE_PRICE_IMPORTER_MONTHLY`, `PADDLE_PRICE_IMPORTER_YEARLY` | Importer Portfolio 가격 ID `pri_...` | 공개 |
| `PADDLE_WEBHOOK_SECRET` | 웹훅 수신 대상(notification destination)의 비밀 키 | **비밀.** 응답·로그·저장소에 남기지 않는다 |
| `PADDLE_DATA_DIR` | 구독·거래 상태와 고객 페이지(`tenants/`)를 저장할 디렉터리. 기본값 `.data/paddle` | 서버 내부 |

- `GET /api/billing/config`는 공개 값만 반환한다. 토큰과 가격 ID 여섯 개가 모두 있고 토큰 접두어가 `PADDLE_ENV`와 맞을 때만 `enabled`가 `true`다. 그 외에는 화면에 구독 버튼 대신 무료 프리뷰 신청 버튼만 보인다.
- `POST /api/paddle/webhook`은 `Paddle-Signature`를 검증한다. 서명이 틀리거나 5분을 벗어나면 401, 비밀 키가 없으면 503을 반환한다. Paddle은 2xx가 아닌 응답을 재전송한다.
- 저장소는 `subscriptions/<sub_id>.json`과 `transactions/<txn_id>.json`에 최신 상태를, `events/<event_id>.json`에 처리한 이벤트를 둔다. 늦게 도착한 이전 이벤트는 최신 상태를 덮어쓰지 않는다. 취소 이벤트에는 결제 기간이 없으므로 마지막으로 받은 종료 시각을 `period_ends_at`에 유지한다. 이 세 디렉터리에는 구매자 이름과 이메일을 저장하지 않는다. 고객이 온보딩에서 입력한 이름과 이메일은 `tenants/<slug>.json`에 저장한다.
- 구독 이벤트마다 운영자에게 메일을 한 번 보낸다. 메일 파일을 쓰지 못하면 500을 반환하고, Paddle이 재전송할 때 다시 시도한다.
- 결제한 고객은 온보딩에서 `/w/{slug}` 페이지를 바로 만든다. `/p/` 페이지는 자동으로 생기지 않는다.

로컬에서는 샌드박스 값을 셸에 넣고 서버를 띄운다. 샌드박스 가격 ID는 Paddle 샌드박스 대시보드의 **Catalog > Products**에 있다.

```sh
export PADDLE_ENV=sandbox PADDLE_CLIENT_TOKEN=test_...
export PADDLE_PRICE_STANDARD_MONTHLY=pri_... PADDLE_PRICE_STANDARD_YEARLY=pri_...
export PADDLE_PRICE_PRO_MONTHLY=pri_... PADDLE_PRICE_PRO_YEARLY=pri_...
export PADDLE_PRICE_IMPORTER_MONTHLY=pri_... PADDLE_PRICE_IMPORTER_YEARLY=pri_...
go run ./cmd/server
```

#### 결제 후 온보딩

1. 결제가 끝나면 `/business/onboarding?txn=<txn_id>`로 이동한다. 서버는 웹훅으로 저장한 거래를 확인한다. 웹훅이 아직 오지 않았으면 화면이 기다린다.
2. 고객이 이름, 주소(slug), 산지, 삽입 도메인, 이메일 등을 입력하면 `/w/{slug}` 템플릿 지도가 바로 공개된다. 구독 하나에 페이지는 하나이며 갱신 결제로 새 페이지를 만들 수 없다.
3. 고객은 공개 링크, 삽입 코드, 비공개 수정 링크를 화면과 환영 메일로 받는다. 운영자는 맞춤 작업에 필요한 내용을 모두 담은 메일을 `support@winegis.com`으로 받는다.
4. 고객은 비공개 수정 링크로 언제든 정보를 바꾼다. slug는 바꿀 수 없다. 바뀐 내용은 운영자에게 메일로 알린다.

- API: `GET·POST·PUT /api/onboarding`, 공개 정보만 주는 `GET /api/onboarding/site/{slug}`. 구현은 `internal/onboarding`이다.
- `/w/{slug}`는 고객이 입력한 도메인에서만 iframe으로 열린다. `www.`가 붙은 주소는 별도 도메인으로 입력해야 한다. 다른 경로는 계속 같은 사이트에서만 열린다.
- 메일은 문의와 같은 경로(`/srv/winemap/contact` -> S3 `contact/` -> Lambda)로 나간다. `kind`가 `onboarding`, `onboarding_edit`, `subscription`이면 `support@winegis.com`으로, `onboarding_welcome`이면 고객에게(Reply-To는 `support@winegis.com`) 보낸다. 메일 저장에 실패해도 페이지는 만들어지며, 화면이 수정 링크를 직접 보관하라고 안내한다.
- 비공개 수정 링크는 비밀이다. 온보딩 메일 사본이 S3 `contact/`에 1년 남으므로 버킷 접근을 넓히지 않는다. `deploy/contacts.sh`는 화면에 토큰을 가려서 출력하고, 내려받은 `.data/contact-inbox` 파일에는 원문이 남는다.

고객 페이지의 원본은 `<PADDLE_DATA_DIR>/tenants/<slug>.json` 파일 하나다(권한 0600). 서버는 요청마다 파일을 다시 읽으므로 고친 뒤 재시작하지 않는다.

| 필드 | 뜻 |
| --- | --- |
| `slug`, `name`, `region`, `domains`, `email`, `website`, `notes`, `lang` | 고객이 입력한 값. `slug`는 파일 이름을 따른다 |
| `plan` | 설정할 때의 요금제. 이후 요금제 변경은 구독 메일로 확인한다 |
| `status` | 운영자가 정하는 값. `template`, `custom`, `inactive` 중 하나 |
| `transaction_id`, `subscription_id`, `customer_id` | Paddle 연결 |
| `manage_token` | 비공개 수정 링크의 토큰. **비밀.** 응답·로그·저장소에 남기지 않는다 |

구독이 끝나면(취소 후 결제 기간 종료) 파일의 `status`와 관계없이 이용할 수 없음 화면이 나온다. 연체(`past_due`)는 계속 공개한다. 연체 끝에 취소되면 마지막으로 받은 결제 기간이 끝날 때까지 공개되므로, 바로 내리려면 `inactive`로 바꾼다. 해지한 고객이 다시 구독하면 `subscription_id`를 새 구독으로 바꿔 기존 주소를 살린다.

맞춤 페이지를 내보내는 순서:

1. `web/w/demo.html`처럼 `web/w/{slug}.html`을 만들고 `web/vite.config.ts`의 `input`에 추가해 배포한다. 이 단계에서는 템플릿이 계속 보인다.
2. 서버에서 상태를 바꾼다. 페이지를 내릴 때는 `custom` 대신 `inactive`를 쓴다.

   ```sh
   sudo -u winemap sed -i -E 's/"status": *"[a-z]+"/"status":"custom"/' /srv/winemap/paddle/tenants/<slug>.json
   ```

3. `https://winegis.com/w/{slug}`를 열어 확인한다. `status`가 `custom`인데 HTML 파일이 없으면 템플릿이 나온다. 값이나 JSON이 잘못되면 그 페이지만 404가 되고 서버 로그에 이유가 남는다.

`custom`으로 바꾼 뒤에는 고객이 이름과 산지를 고쳐도 페이지에 반영되지 않고 요청 메일로만 온다. 도메인, 이메일, 웹사이트, 요청 사항은 바로 저장된다.

**배포 순서: Terraform apply가 코드 배포보다 먼저다.** `plan -out`에서 EC2 교체가 없는지 확인하고 승인받은 뒤 Lambda(`contact_notify`)와 CloudFront(`/api/onboarding*`)를 적용한다. 순서가 바뀌면 이전 Lambda가 고객 환영 메일을 고객이 아닌 문의 수신함으로 보내고, CloudFront가 온보딩의 POST와 PUT을 거부한다.

#### 운영에서 켜기 (운영 변경 승인 필요)

환경변수를 넣기 전에 1번과 2번을 끝낸다. 그 전에 결제를 받으면 웹훅이 서버에 도착하지 않거나 저장되지 않는다.

1. CloudFront가 웹훅과 온보딩의 POST를 받게 한다. `deploy/terraform/cloudfront.tf`의 `/api/paddle/webhook`과 `/api/onboarding*` 동작이 POST를 허용한다. 두 동작은 GET, HEAD, OPTIONS만 허용하는 `/api/*` 블록보다 앞에 있어야 한다. `plan -out`으로 EC2 교체가 없는지 확인한 뒤 apply한다.
2. 서버에서 저장 디렉터리와 설정 파일을 준비한다. systemd가 `ProtectSystem=strict`로 실행하므로 `ReadWritePaths`가 없으면 저장에 실패해 500을 반환한다.

   ```sh
   install -d -o winemap -g winemap -m 700 /srv/winemap/paddle
   # 이 파일에 PADDLE_* 값을 적는다. 이미 있으면 값을 지우지 않는다.
   [ -f /etc/winemap-paddle.env ] || install -m 600 /dev/null /etc/winemap-paddle.env
   install -d /etc/systemd/system/winemap.service.d
   cat > /etc/systemd/system/winemap.service.d/paddle.conf <<'UNIT'
   [Service]
   EnvironmentFile=/etc/winemap-paddle.env
   Environment=PADDLE_DATA_DIR=/srv/winemap/paddle
   ReadWritePaths=/srv/winemap/paddle
   UNIT
   systemctl daemon-reload && systemctl restart winemap
   ```

3. Paddle에서 웹훅 수신 대상을 `https://winegis.com/api/paddle/webhook`으로 만든다. 이벤트는 `subscription.created`, `subscription.activated`, `subscription.updated`, `subscription.canceled`, `subscription.past_due`, `transaction.completed`를 고른다. 발급된 비밀 키를 `PADDLE_WEBHOOK_SECRET`에 넣는다.
4. Paddle의 **Checkout > Checkout settings > Default payment link**를 `https://winegis.com/business`로 정한다. 비어 있으면 결제창이 열리지 않는다.

라이브로 바꿀 때는 라이브 계정에 상품, 가격, 클라이언트 토큰, 웹훅 수신 대상을 새로 만든다. 샌드박스 ID는 라이브에서 쓸 수 없다. **Website approval**에서 `winegis.com`이 승인됐는지 확인하고, `/etc/winemap-paddle.env`의 값을 모두 라이브 값으로 바꾼 뒤 재시작한다. EC2를 교체하면 `/srv/winemap/paddle`도 사라진다. 결제 기록의 원본은 Paddle에 있지만 고객 페이지(`tenants/`)는 이 디렉터리에만 있으므로 교체 전에 옮겨 둔다. 잃었다면 S3 `contact/`의 온보딩 메일을 보고 다시 만든다.

## 론 (2026-10-19)

- 콘텐츠: 생산자 167곳·뀌베 1644종. 남부 론 납품에서 기존 ID를 보존해 생산자 96곳·뀌베 867종을 추가했다. 납품 패치 기준 저장소에만 존재하던 Nalys 4종도 조사 기록과 대조해 포함했다. 다른 작업의 Vignerons Créateurs·Grangeneuve는 이번 조사 패치 범위 밖이라 가져오지 않았다.
- 조사 한계: 대상 123곳 중 목록 확인 56곳·부분 확인 67곳. 과거·미확인 33행은 신규 추가에서 제외했다. 공식 카탈로그 등재는 현재 생산·재고 보증이 아니며, 좌표가 없는 생산자는 임의 위치로 표시하지 않는다.

- 범위: Inter Rhône 공식 목록의 와인 AOC 전체. 54개 **AOC·세부 명칭 항목**(AOC 54개라는 뜻은 아님): 코트 뒤 론 1, 빌라주 1, 지명 빌라주 21, 크뤼 18, 기타 론 계곡 AOC 11, 천연 감미 와인 2. 증류주(fine·marc)와 IGP는 이번 AOC 지도 범위에 포함하지 않는다.
- 원천 목록·개별 공식 URL·확인일: `internal/aoc/rhone_catalog.json`. INAO 2026-10-12 공개본의 `id_denom`으로 연결한다. 부서 이름으로 고르지 않아 보졸레 등 인접 산지가 섞이지 않는다. Laudun은 크뤼이며 Rasteau 일반 와인·천연 감미 와인은 별도 항목이다.
- 재현 명령(기존 부르고뉴·보르도 원본도 유지):
  ```sh
  python3 scripts/fetch_rhone_sources.py cadastre
  python3 scripts/fetch_rhone_sources.py geology
  python3 scripts/fetch_rhone_sources.py hydro
  python3 scripts/fetch_rhone_sources.py dem  # 7zz 필요, 수 GB 다운로드·압축 해제
  go run ./cmd/pipeline dem
  go run ./cmd/pipeline analysis  # 경사·향 레이어
  go run ./cmd/pipeline extras -only geology,hydro,rhone,rhone-lieuxdits,terrain
  uv run scripts/build_rhone_outlines.py  # 론 선택 강조용 표시 요약선
  ```
  `dem` 변환은 도 경계의 NoData를 병합하므로 **기존 D021·D071·D089 ASC도 같은 입력 디렉터리에 유지**한다. `terrain`은 두 산지 인덱스의 범위를 합쳐 `terrain.pmtiles`를 다시 만든다. 부르고뉴 `build`를 다시 실행했다면 위 `extras ... terrain`을 마지막에 실행한다. 기대한 INAO 명칭·경계나 고도 표본이 사라지면 빌드를 실패시킨다.
- 52개 항목은 INAO 필지 경계로 표시한다. **Visan·Duché d’Uzès는 이 공개본에 필지 경계가 없어** 검색·목록·상세 정보만 제공한다. 임의 중심점·0 면적·추정 도형을 만들지 않는다. 법적 경계나 실제 식재·소유 면적을 뜻하지 않는다.
- **표시용 통합 외곽선(2026-10-23)**: 원래 INAO 필지 면과 상세 경계는 그대로 두고, 선택 강조에만 아펠라시옹별 concave hull 외곽선만 사용한다. `uv run scripts/build_rhone_outlines.py`가 같은 원본의 `id_denom`으로 묶고, Lambert-93에서 5 m 입력 단순화·concave hull ratio 0.12·내부 구멍 제거 후 `rhone.json.outlines`를 만든다. 모든 선은 `approx:true`, `meaning:display-summary`, 출처 URL·방법을 가지며, 실제 인정·식재·소유 경계로 사용하면 안 된다. 경계 없는 두 항목에는 선을 만들지 않는다. `extras ... rhone` 재생성 뒤 이 스크립트를 반드시 실행하고, 새 데이터 → 코드 순서로 배포한다(각각 별도 승인 필요).
- API: `/api/rhone`(AOC 목록·리외디), `/api/rhone/{id}`(지질 상세), `/tiles/rhone/{z}/{x}/{y}.mvt`, `/tiles/rhone-lieuxdits/{z}/{x}/{y}.mvt`. 장소 참조 `rh:<id>`는 기존 생산자·뀌베 연결 형식을 그대로 사용한다. 공식 출처가 확인된 생산자 26곳·뀌베 336종을 등록했다(2026-10-18, 북부·남부·디우아·코스티에르 포함, 공식 카탈로그가 없는 곳은 수입사 자료를 `secondary`로 표시). 전체 생산자·와인 목록은 아니며, 과거 생산만 확인된 뀌베는 넣지 않았다. 셀러 위치는 공식 주소와 BAN 번지 일치가 확인된 14곳만 표시한다.
- UI: 기존 산지 전환·검색·상세 패널에 통합. AOC 목록에서 경계 없는 항목도 선택할 수 있다. 분류별 색상은 부르고뉴 등급과 별개이며 ‘기타 AOC’는 하위 등급이 아니다.
- 2026-11-12 로컬 기준: [RVF 공개 프로필 957건을 대조](docs/rhone-rvf-import-2026-11-12.md)해 론 생산자 946곳을 제공한다. 위치를 확인한 327곳만 지도에 표시하며(2026-12-05 보강: [근거](docs/producers-issue13-2026-12-05.md)), 뀌베는 1,753종이다. [위치와 대표 뀌베 출처](docs/rhone-rvf-pins-and-wines-2026-11-12.md) · [리외디 연결·Les Bessards 지명 정정](docs/rhone-enrichment-2026-11-12.md).
- 지형: IGN RGE ALTI 5 m(D007·026·030·042·069·084), 고도·평균 경사·향, 3D, 경사/향 레이어, 직접 그리는 단면도를 제공한다. 단면의 론 AOC 분류는 부르고뉴 등급과 별개다.
- 지질: [BRGM BD Charm-50](https://infoterre.brgm.fr/page/cartes-geologiques-departementales-150-000-bd-charm-50), 위 6개 도의 1:5만 지표 지질과 AOC별 면적 비율. 하천·수면: [IGN BD TOPO WFS](https://data.geopf.fr/wfs/ows), bbox 3.8,43.3–6.1,45.7. 리외디 12,160곳: [Etalab 지적도](https://cadastre.data.gouv.fr/datasets/cadastre-etalab), 같은 도의 지명 구역 중 AOC와 20% 이상 겹치는 곳(10 m 격자 추정). 리외디는 별도 등급·실제 식재·소유 경계가 아니다. 지도와 같은 분류 우선순위(광역보다 세부 분류 우선)를 적용한 뒤 가장 많이 겹치는 AOC를 연결하며, 생산자 와인과의 지적도 연결은 공식 근거 없이 추정하지 않는다.
- IGN 5 m 원본 배포일: D007·026·030·084는 2022-12-16, D042·069는 2023-08-10. 이는 배포일이며 모든 지점의 측량일이 같다는 뜻은 아니다. 다운로드 스크립트는 공식 Atom 카탈로그에서 현재 파일명을 확인한다. 기초 고도는 [IGN RGE ALTI](https://geoservices.ign.fr/rgealti), Licence Ouverte.
- 브라우저 검사: `CHROME=... node web/scripts/rhone.mjs http://127.0.0.1:8090 .tmp/shots`. 데스크톱·모바일, 54개 목록, 선택 강조, 경계 누락 안내, 검색과 산지 전환·실제 3D 고도를 확인한다. `rhone-enriched.mjs`는 리외디·지질·하천·뀌베/생산자 이동·그린 단면의 AOC 선택을 검사한다.
- 운영 배포는 별도 승인 후 **데이터 → 코드** 순서로 실행한다. 이번 작업은 로컬 구현·검증만 수행했다.

- 산지 선택은 세 산지 공통 AOC 드롭다운을 사용한다. 부르고뉴는 세부 지역별 마을·그랑 크뤼 AOC 및 지역 명칭, 보르도는 권역별 AOC, 론은 분류별 항목을 표시한다. 개별 1er 크뤼 밭·샤토는 검색과 지도에서 선택한다. 공통 선택·상세 이동·모바일 검사는 `CHROME=... node web/scripts/appellations.mjs http://127.0.0.1:8090`으로 실행한다.
- 보르도·론 언어 회귀 검사: `CHROME=... node web/scripts/rhone-language.mjs http://127.0.0.1:8090`. 영어·일본어의 지도 라벨·산지 목록·검색·상세, 한국어 전환, 아틀라스↔위성 전환과 새로고침 후 언어·배경 유지를 데스크톱과 모바일에서 확인한다.


### 나무·숲 3D 시범 (로컬 구현)

- 건물 높이와 나무·숲은 별도 체크박스 없이 자동 표시한다. 리외디 경계·이름은 기본 체크이며 사용자가 끌 수 있다. 지도 3D 버튼으로 전환한 뒤 그랑 크뤼 주변으로 확대한다. 안내 카드는 제거했으며 출처는 지도 하단, 오류는 실패 시에만 표시한다. 3D·줌 14 이상에서만 표시하며 지형 분석 중에는 숨긴다. 보르도에는 아직 데이터가 없다.
- IGN LiDAR HD 59타일, Licence Ouverte 2.0. 타일별 측량일·출처 URL과 원본 SHA-256은 `.data/build/canopy-grand-cru/<타일>.json`의 provenance에 보존한다.
- class 5(높은 식생)와 MNT 차이로 5m 수관을 만든다. 5개 이상 반환점·식생 비율 50% 이상·건물 반환점 없음·높이 3–45m 조건. 492,541개 표본은 **나무 개수가 아니다**. 개별 나무나 수종을 재현하지 않으며 빈 셀을 메우지 않는다.
- 지도 지형은 기존 DEM을 그대로 쓴다. 수관만 별도 3D mesh로 얹고 기존 지형 과장률 위에 실제 식생 높이를 더한다. 경사·단면 계산과 건물 레이어는 변경하지 않는다.
- 재생성: IGN 메타데이터 feature 1개 JSON 및 해당 url_npl(LAZ), url_mnt(TIFF)를 내려받아 `uv run deploy/build-canopy.py --metadata metadata.json --points tile.copc.laz --ground tile-mnt.tif --output web/src/data/canopy-vosne.json`. 원본은 git에 넣지 않는다.
- 검증: `uv run deploy/build-canopy.py --self-test`, 웹 테스트·빌드, `CHROME=... node web/scripts/canopy.mjs` (저장소 루트에서 실행). 데이터와 Three.js는 레이어를 켰을 때만 내려받는다.

#### 전체 확대 대상 산정 및 성능 재현

- `uv run deploy/canopy-targets.py`: 등록된 INAO 밭 경계, 리외디 bbox, 샤토 좌표 주변 500m와 교차하는 Lambert-93 1㎢ 타일을 중복 제거한다. 광역 AOC의 넓은 bbox 전체를 수집하지 않는다. 원본 shapefile의 링을 수집 범위로 사용하고 make_valid로 보정한다. 내부 구멍도 보수적으로 포함하므로 실제 밭 경계를 새로 정의하는 용도가 아니다.
- `python3 deploy/canopy-catalog.py`: 대상 타일의 IGN 메타데이터를 페이지별 조회하고 최신 배포본을 선택한다. 누락을 별도 기록한다. 이 단계는 원본 다운로드나 서비스 반영이 아니다.
- 두 스크립트 모두 `--self-test` 제공. 생성 결과는 `.data/build/canopy-targets.json`, `.data/build/canopy-catalog.json`이며 git 제외다.
- `CHROME=... node web/scripts/canopy-perf.mjs`: 본 로마네·샤블리 대표 화면에서 3D 지형·숲 ON/OFF 각각 3회 회전, 3D 10회 토글 후 JS heap, 실행 오류를 측정한다. 결과는 `.tmp/canopy-expansion/performance.json`. CPU 4배 저속 + 390×844 화면은 데스크톱 GPU를 쓰는 모의 조건이지 실제 휴대폰 검증이 아니다.
- 확대 전 1㎢ 시범 측정(2026-10-18): PC ON 평균 119.8fps / OFF 119.2fps, 모바일 크기·CPU 4배 저속 ON 84.0fps / OFF 88.9fps. 반복 토글 후 JS heap 변화는 각각 -1.07MiB / +0.54MiB, pageerror 0. 장시간·GPU 메모리·전체 지역 동시 표시 성능과 실기기는 미검증이다.

- 2026-10-18 대상 산정 결과: 부르고뉴 2,583개, 보르도 5,107개(총 7,690개 1㎢ 타일). 입력은 클리마 851개, 리외디 3,075개, 보르도 AOC 42개·샤토 191개. 경계 중복은 타일 단위로 제거했다.
- 샤토 7곳은 기존 좌표가 없어 개별 주변 500m 산정이 불가능하다. AOC 수집 범위에 포함되는지와 무관하게 좌표 미확인으로 기록한다: Balestard la Tonnelle, La Commanderie, La Fleur Morange, Mangot, Montlisse, Clos de l’Oratoire, Clos Saint-Julien.
- 전 지역 원본 전처리는 아직 시작하지 않았다. 시범 LAZ 크기 단순 외삽만 약 1.56TB(별도 MNT 제외)이며 파일별 크기·처리 시간을 실측한 총량이 아니다. 운영 배포와 로컬 확대 검증은 별도다.
- IGN 카탈로그 조회 결과(2026-10-18): 대상 7,690개 모두 점군·MNT URL이 있는 메타데이터 확인, 카탈로그상 누락 0. 원본 파일의 다운로드 성공·유효성·수관 생성 성공을 뜻하지 않는다. 조회 페이지는 재개용 캐시이므로 이후 최신 배포를 재조사할 때는 새로운 `--cache` 경로를 지정한다.


#### 그랑 크뤼 우선 확대 (2026-10-18)

사용자 결정으로 전체 7,690타일 처리는 보류하고, 부르고뉴 그랑 크뤼 33개 AOC / 지도 항목 64개의 경계 주변 500m와 교차하는 **59타일**만 처리한다. 보르도는 제외한다.

- 대상 재산정: `uv run deploy/canopy-targets.py --scope grand-cru --output .data/build/canopy-grand-cru-targets.json`.
- IGN 메타데이터는 같은 날 검증한 전체 카탈로그의 해당 59개를 `.data/build/canopy-grand-cru-catalog.json`으로 추렸다. 원본 URL은 모두 있으나 다운로드·처리 성공과는 별도다.
- 로컬 순차 처리: `uv run deploy/process-canopy.py`. 출력은 `.data/build/canopy-grand-cru/`, 진행 상태는 그 안의 `status.json`이다. 완료된 출력은 재사용하고 작업 디렉터리에 이번 배치가 받은 원본만 성공 후 삭제한다. 실패하면 원본을 보존하고 중단한다. 기존 조사 원본은 건드리지 않는다.
- 식생 없는 타일은 정상적인 빈 결과로 저장한다. 실패·미수집과 구별한다. 59개 타일 모두 식생 표본 생성 및 검증 완료. 로컬 지도에 연결했으며 운영에는 배포하지 않았다.
- 동시 실행을 막는 `.processing` 디렉터리가 남았다면 프로세스가 종료됐는지 먼저 확인한다. 실행 중인 잠금을 삭제하지 않는다.

- `python3 deploy/index-canopy.py`: 완료 상태·59개 대상·표본 범위·출처 일치를 검사하고 `index.json`을 생성한다. `/api/canopy/index.json` 및 `/api/canopy/<타일>.json`으로 배포 데이터 디렉터리에서 제공한다(상태/원본 파일은 노출하지 않음).
- 나무·숲은 3D 모드에서 자동 활성화되며, 줌 14+/기울기 20°+에서 현재 화면과 겹치는 타일만 받는다. 화면 밖 타일은 요청 취소 및 mesh/renderer 해제. 스타일 변경은 현재 화면 타일만 재연결한다. 타일 오류는 안내하며 3D OFF/ON으로 재시도한다.
- 향후 배포 시 데이터(위 출력 디렉터리와 index) → 코드 순서가 필요하다. 운영 배포와 push는 별도 승인 후 수행한다.

#### 59타일 로컬 검증 결과 (2026-10-18)

- 원본 처리/구조/카탈로그 출처 일치: 59/59, 식생 표본 492,541개, JSON 16,881,531 bytes(색인 제외), 오류 0. 측량일은 타일별 2023-02-14, 2023-03-17 또는 2025-01-26이며 현재의 나무 상태를 보장하지 않는다.
- PC 1440×900 / 모바일 크기 390×844에서 샤블리·몽라셰·코르통·본 로마네 표시, 구역 이동 후 이전 GPU 레이어 제거, 축소 시 해제, 스타일 교체, 경사 분석 중 숨김, 색인/개별 타일 503 및 재시도, 보르도 비활성 검증. 모바일 언어/산지 선택/숲 안내창 겹침 수정.
- ON/OFF 3회 회전 평균: PC 본 로마네 119.9/119.9fps, 샤블리 119.9/119.9fps. CPU 4배 저속 모바일 크기 본 로마네 99.7/107.8fps, 샤블리 110.1/118.0fps. ON p95 프레임 9.9–13.0ms. 10회 토글 후 JS heap 증가 0.34–0.40MiB, OFF 후 수관 레이어 0개, pageerror 0.
- 원시 성능 결과 `.tmp/canopy-expansion/performance.json`, 화면 캡처 `.tmp/shots/canopy-*.png`. 이 실행의 `network` 항목은 브라우저 resource timing 버퍼 한도로 전체 전송량을 나타내지 않아 성능 판정에서 제외했다. 스크립트에서는 해당 통계를 제거했다.
- 이는 데스크톱 GPU 기반 측정이다. 실기기/느린 이동통신/장시간 GPU 메모리 누수/59타일 동시 표시 성능은 검증하지 않았다. 59개 전체를 동시에 로딩하는 구현은 아니다. 운영 배포는 별도 승인 후 수행한다.

- 기존 경사·단면·비교·마을 통계 브라우저 회귀검증(terrain.mjs) 통과, 오류 0. 웹 빌드·39개 테스트와 Go test/vet/staticcheck 통과.

## 샴파뉴 지적 필지 탐색

`uv run scripts/build_champagne.py`로 Cadastre Etalab(2026-09-01)과 IGN BD TOPO Vigne를 결합한 클릭 가능 지적 필지를 생성한다. `.data/build/champagne/index.json`이 있으면 샴파뉴 지역 선택이 활성화된다. 코뮌별 지연 로딩을 사용하며, `/api/champagne`와 `/api/champagne/{insee}`를 제공한다. 산출물은 기존과 같이 코드와 별도 배포 대상이다. 확대하면 리외디(지적도 지명 구역)를 먼저 표시하고, 더 가까이에서 개별 필지선을 표시한다. 생산자 출처가 확인된 일부 뀌베는 원료가 나온 리외디와 양방향으로 연결한다.

이는 **공식 AOC 경계가 아니다.** 실제 지적 경계와 IGN 포도 재배 구역이 50% 이상 겹치는 탐색 후보이며, AOC·생산자 소유·크뤼 등급을 추정하지 않는다. 데이터 수집 범위·누락·라이선스·INAO 도면 조사 및 AOC 연결 제한은 [샴파뉴 데이터 기록](docs/champagne-data.md)을 따른다. 브라우저 검증: `CHROME=… node web/scripts/champagne.mjs [baseURL]`.

### 나파·윌래밋 AVA (로컬 추가)

- 기존 지도·검색·상세 패널에 나파 18개, 윌래밋 12개 AVA를 추가한다. AVA는 품질 등급이 아니다. 면적은 전체 경계의 면적이며 식재 면적·소유 경계가 아니다. Los Carneros와 Wild Horse Valley의 나파 외 경계도 보존한다.
- 경계: [TTB AVA Map Explorer](https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer)의 Established만 수집한다(CC0). 법적 경계는 27 CFR Part 9가 우선한다. 원본 속성·조회 시각·요청 URL을 보존하고 NAD83 원본은 EPSG:4326으로 요청한다. Laurelwood/Tualatin CFR 중복 `9.` 오류는 정규화 필드만 교정한다.
- 고도: USGS 3DEP 1/3 arc-second 약 10 m, NAVD88(m), public domain. 원본 7개 약 3.42 GB. 3D는 Web Mercator 재투영·쌍선형 보간·Terrarium PNG(z5–13, 512px), 구역 밖 원본 미포함 부분은 표시 연속성을 위해 보간한다. 요약은 UTM 10N 100 m 간격 내부 표본의 최소·최대·평균이며 정밀 극값/측량 결과가 아니다. 출처 발행일은 측량일을 의미하지 않는다. USGS는 가공 결과를 보증하지 않는다.
- 경사·향·단면, 미국 토양·생산자·대표 와인은 이번 범위에 포함하지 않는다. 없는 정보를 추정하여 채우지 않는다. 고도 처리 완료 전에는 AVA 3D/고도 요약을 표시하지 않는다.

```sh
python3 scripts/fetch_ava_sources.py
cp .data/raw/ava/established.geojson .data/build/ava.geojson
uv run scripts/build_ava_terrain.py
python3 -m unittest discover -s scripts -p 'test_fetch_ava_sources.py'
uv run --with rasterio --with numpy --with pillow --with mercantile python -m unittest discover -s scripts -p 'test_ava_terrain.py'
CHROME=<chrome-headless-shell> node web/scripts/ava.mjs http://127.0.0.1:18093
```

원본/카탈로그는 `.data/raw/ava/`, 서버 입력은 `.data/build/ava.geojson`, `ava-elevation.json`, `ava-terrain-{region}.pmtiles`. `ava-terrain/`은 아래 패키징 명령의 입력이다. 타일과 원본 해시가 일치하면 재실행 시 완료 파일을 재사용한다. 원본이 바뀌면 기존 `ava-terrain`을 별도 보관하고 새로 생성한다. 향후 배포는 데이터→코드 순서이며 별도 승인이 필요하다. 이번 작업은 운영을 변경하지 않는다.

TNM 조회 장애 때는 자동으로 오래된 자료로 대체하지 않는다. 이번에 저장한 카탈로그를 명시적으로 재사용하려면 `uv run scripts/build_ava_terrain.py --catalog .data/raw/ava/dem/catalog.json`으로 실행한다. 중단된 TIFF 다운로드는 이어받는다.

#### AVA 로컬 검증 (2026-10-18)

- 경계 30개(나파 18/윌래밋 12), 고도 요약 30개. PNG 타일 4,553개(504/4,049), 총 1,854,041,031 bytes. 메타데이터와 실제 파일 수 일치 및 빈 파일 없음 확인.
- `ava.mjs`: 한·영 패널, AVA 검색, 내부 영역 클릭, 선택 강조, 면 hover 미사용, 위성/지도 교체, 저장, 공유 링크 복원, 두 산지 3D 및 양수 지표 고도 조회, 부르고뉴 복귀, 모바일 390×844 지역/언어 버튼 겹침 없음 통과. AVA 타일 HTTP 오류/pageerror 0. 화면은 `.tmp/shots/ava-*.png`.
- 기존 `hover.mjs`/`terrain.mjs` 회귀 통과. Python 9개, AVA Go 테스트, Go 전체 test/vet, staticcheck 2026.1, 웹 build 통과. 웹 전체는 42개 중 41개 통과: 별도 생산자 콘텐츠의 `Single-Vineyard collection.` 한국어 번역 누락에서 locale 검사 1개 실패. 해당 콘텐츠 변경은 이 작업에서 수정하지 않았다.
- 실제 모바일 기기·운영 배포는 검증하지 않았다. 3D는 전처리한 지표 고도이며 건물/나무 높이를 포함하지 않는다.

- 2026-10-19 AVA 표시 위계 보완: 전체 AVA는 금색 광역 경계·큰 이름, 하위/중첩 AVA는 밝은 청록색으로 구분한다. 위성사진에는 어두운 경계 외곽선과 글자 halo를 추가하며, 밝은 지도에는 같은 색 계열의 어두운 선과 밝은 halo를 사용한다. 전체 이름은 단일 지점으로 표시한다. 전체 채색은 줌 10.5부터 숨기지만 전체 이름은 11.5까지 유지하고 12.5까지 서서히 숨긴다. 세부 이름은 줌 10부터 10.5까지 서서히 표시한다(나파 3km 축척 화면에서 표시 확인). 품질 등급 구분은 아니다. 공통 AVA 렌더러로 나파·윌래밋에 적용한다. 웹 build/타입 검사, 관련 테스트 8개, AVA 브라우저 검증(3D·검색·클릭·저장·공유·언어·모바일·배경 전환) 통과.

#### 미국 하위 재배 구역 (2026-10-19 로컬)

- AVA 이름은 전체/하위를 모두 단일 Point로 표시한다. 폴리곤 타일마다 이름이 반복되던 문제를 제거했다. `ava-labels.mjs`는 McMinnville·Oakville의 줌 10.5/12/14/16, 평면/3D에서 ID별 라벨 1개를 검사한다.
- AVA 색인 응답이 늦어도 최초 지도의 라벨 소스를 갱신한다. `ava-loading.mjs`는 응답을 지도 생성 뒤로 지연해 한영·PC/모바일에서 산지 전환 없이 라벨이 나타나고 카메라가 유지되는지 검사한다.
- 나파: [Napa County Permitted Agricultural Fields](https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0)의 `is_active=1 AND crop_list='GRAPE, WINE'` **등록 구역 2,051개**. 혼합 작물·비활성 구역은 제외한다. 실제 식재·지적·소유 경계로 해석하지 않는다. 기존 지도 산출물에는 이름을 넣지 않았지만 원본의 `site_narrative`·`location_narrative`에는 일부 밭 이름·주소가 있다. 2026-10-20에 원본 속성을 다시 조회해 공식 이름·위치 설명과 대조한 23곳만 연결했다. 이름·소유자·주소가 비슷하다는 이유만으로 연결하지 않는다. 카운티 원본의 표시용 데이터 면책 조건을 유지한다.
- 윌래밋: [Geofabrik Oregon 2026-10-17](https://download.geofabrik.de/north-america/us/oregon-261017.osm.pbf)에서 OSM `landuse=vineyard` 면을 추출해 수록된 AVA와 교차하는 **700개**를 표시한다(그중 이름 속성이 있는 면 145개). OSM의 수록 누락·오류가 있으며 최신 식재·소유권·공식 필지를 보증하지 않는다. © OpenStreetMap contributors / ODbL 1.0. `/api/us-vineyards/willamette`로 가공 좌표·출처·라이선스를 공개하며 TTB/카운티 원본과 분리한다.
- [Oregon Wine Board Vineyard Atlas](https://industry.oregonwine.org/resources/toolkits/vineyard-atlas/)는 2027년 공개 예정이며 전체 DB/다운로드가 공개되지 않는다고 명시한다. 해당 데이터나 비공개 재배 블록은 사용하지 않았다. 확인하지 못한 더 작은 경계를 만들지 않는다.
- 작은 구역은 줌 12부터 0.5–1.4px 경계, 있는 이름은 줌 12부터 단일 지점으로 표시한다. 클릭하면 출처·한계·경계 다운로드를 기존 상세 패널 형식으로 제공한다. AVA는 기존 굵기 유지. 면적/이름만으로 생산자 소유나 와인을 연결하지 않는다.
- 원본은 `.data/raw/us-vineyards`, 산출물은 `.data/build/us-vineyards`. 카운티 원본에서 잘못된 도형 5개는 Shapely `make_valid`로 보정했고 각 feature의 `geometry_repaired`로 기록했다. 다운로드는 원본 건수/고유 ID, Oregon PBF는 제공 MD5를 검사한다. 데이터 게시·운영 배포는 별도 승인 대상.

```sh
python3 scripts/fetch_us_vineyards.py
uv run scripts/build_us_vineyards.py
uv run --with osmium==4.3.1 --with shapely==2.1.2 python -m unittest discover -s scripts -p test_us_vineyards.py
CHROME=… node web/scripts/ava-labels.mjs http://127.0.0.1:18093
CHROME=… node web/scripts/us-vineyards.mjs http://127.0.0.1:18093
```

### 산지 경계 표시 기준

- 부르고뉴의 작은 밭과 미국 재배 구역·상파뉴 지적 필지는 얇은 선을 유지한다. 나파·윌래밋의 큰 AVA는 기존 2px(하위) / 3px(전체) 경계를 유지한다.
- 보르도·론은 각 분류의 색을 유지하면서 위성사진에서 경계색을 밝게 하고, 확대 시 채색을 줄인다. 상파뉴는 큰 코뮌 경계(최대 2px + 대비용 외곽선)와 작은 지적 필지(0.5–1.6px)를 구분한다. 코뮌·지적 필지는 공식 AOC 경계가 아니다.
- 론은 줌 8–10에도 간략화한 경계를 제공하고 줌 11부터 작은 조각을 포함한 원래 상세 경계로 전환한다. 저배율에서 작은 조각의 채색은 유지하며, 경계 타일은 기존 400 KiB 제한을 유지한다. 재생성: `go run ./cmd/pipeline extras -only rhone`. 화면 검증: `CHROME=… node web/scripts/boundary-consistency.mjs [baseURL]`.

### 미국의 이름 있는 밭

- **2026-10-20 위치 연결 후속(로컬, 식별 미완료)**: 기존202개목록 중 기존출처 연결179개(경계/등록60·대표점119)를 보존하고, 사용자요청에따라 **위치미확인 후보22개/23점**을 추가했다. Silver Belt1곳은 좌표가없다. 지도 연결201개는201개 실제밭위치확인이 아니다. 새후보는 `?`와상세의위치미확인안내·후보반경(최대9.75km)으로기존추정점 `≈`와구분한다. 기존물리적추정점108개(지도정합96·Google12),같은밭별칭1개는변경하지않았다. 카운티등록구역은밭전체·식재·소유경계와다를수있다. 전체미국/세산지전수완료가아니다. 근거·한계는 `docs/us-vineyard-registration-2026-10-20.md`,새후보는 `docs/us-vineyard-area-estimates-2026-10-20.md`,현재202개대장은 `docs/us-vineyard-coverage-2026-10-20.json`. 기존100곳Google재검색10수정/9동일부지대조/81기존추정유지기록은그대로보존한다. 아래143개/7곳은이전수집단계snapshot이다.

- `content/us-vineyards.json`: 공식 자료로 확인한 이름 143개(나파 48, 소노마 41, 윌래밋 54). 설명 31개, 품종 67개, 식재 연도 50개. 미국 전체 전수 목록이 아니며, 소유 관계나 현재 독점 공급을 의미하지 않는다. 수집 근거·한계는 `docs/us-content-2026-10-19.md`.
- 이름만 확인한 밭에 좌표나 익명 카운티 구역을 임의로 붙이지 않는다. `geometry_ids`로 명시한 7개 밭/블록만 기존 OSM 경계와 연결한다. 나머지는 `위치 미확인`으로 검색되며 확대 버튼을 표시하지 않는다. 원래 OSM 출처·ODbL과 공식 이름 출처를 구분한다.
- 나파 카운티 등록 구역 2,051개와 별도로, OSM에서 이름과 폴리곤이 있는 나파 구역 12개를 수록했다. `scripts/fetch_named_vineyards.py`는 나파·소노마 주변 원본을 수집하지만, `scripts/build_us_vineyards.py`는 현재 나파 AVA와 교차하는 닫힌 way만 지도에 넣는다. 와이너리 주소를 밭의 위치로 대신 쓰지 않는다.
- 기존 오리건 OSM 데이터에서 `landuse=vineyard`로 태그된 AVA 전체 구역 56개를 개별 밭에서 제외했다. 수정 후 윌래밋 644개 구역, 이름 58개. 나파·윌래밋의 이름 있는 OSM 구역도 검색 가능하다.
- 브라우저 확인: `CHROME=… node web/scripts/named-vineyards.mjs [baseURL]`. 공식 목록은 일부 조사분이며 나머지 생산자·과거 공급 밭·좌표·블록 경계 조사는 미완료다. 이름이 확인된 것과 지도 경계까지 확인된 것을 같은 완료 상태로 취급하지 않는다.

#### 소노마와 개별 밭 이름 확대 (2026-10-19)

- 소노마 TTB AVA 19개를 기존 탐색에 추가. 카르네로스는 나파·소노마 공유 단일 ID이며, 원본의 동일 West Sonoma Coast 중복 레코드는 하나로 유지한다. Sonoma County 자체를 AVA로 만들거나 Northern Sonoma를 전체 카운티 경계로 오인하지 않는다.
- 재현: `python3 scripts/fetch_ava_sources.py --output .data/build/ava.geojson` → `python3 scripts/fetch_sonoma_avas.py` → `python3 scripts/fetch_named_vineyards.py` → `uv run scripts/build_us_vineyards.py`.
- 소노마 OSM 이름 있는 면 37개, 고유 이름 27개(밭 내부 블록 포함)를 지도·검색·상세에 연결. 공식 출처 명칭 목록은 이후 콘텐츠 보강까지 총 143개로 확대했다. 이름 목록과 OSM geometry는 별개 출처이고 명시적으로 연결된 7곳 외에는 같은 위치로 추정하지 않는다.
- 소노마는 USGS 3DEP 기반 고도·3D를 로컬 연결했다(2026-10-19, 19 AVA·1,202타일). 전체 미국 밭 전수 수록이 아니며, OSM 미등록 이름·공식 목록의 미연결 밭은 계속 조사 대상이다. 생산자 와인명/뀌베를 독립된 밭으로 부풀리지 않는다.

#### 뉴질랜드·남아공 (2026-12-23)

- 뉴질랜드 와인 GI 19곳과 남아공 Wine of Origin 이름 150곳을 **이름만** 싣는다. 공식 경계는 공개 라이선스를 확인하지 못해 커밋하지 않는다: [뉴질랜드](docs/new-zealand-sources-2026-12-23.md), [남아공](docs/south-africa-sources-2026-12-23.md).
- 재현: `python3 scripts/build_origin_names.py`가 `scripts/origin_names.json`에서 카탈로그와 이름 지점을 만든다. `scripts/convert_official_boundaries.py`는 공식 경계를 검사해 git이 무시하는 `.tmp/`에만 쓴다.

#### 미국 전국 AVA (2026-12-22)

- 산지 추가: 파소 로블스 12개, 샌타바버라, 왈라왈라 밸리, 핑거 레이크스, 그리고 나머지를 모은 `us-ava`. 전체 276개 AVA(34개 주)다. 나파·소노마·윌래밋은 기존 TTB 경계를 그대로 쓴다.
- 경계: [UC Davis Library AVA Project](https://github.com/UCDavisLibrary/ava)(CC0). 27 CFR Part 9 문구를 바탕으로 그린 자료이며 법적 경계는 규정이 우선한다. 지도용으로 단순화했고(AVA별 면적 변화 1% 미만) 상세 패널에 TTB 자료와 구분해 표기한다. 원본 오류 교정은 `scripts/build_us_avas.py`의 `CFR`·`RENAME`·`WITHIN`에 있다.
- 재현: 스크립트 첫머리의 내려받기 명령 → `uv run scripts/build_us_avas.py .tmp/ava --accessed YYYY-MM-DD` → `content/us-avas.geojson`. 서버는 시작할 때 `.data/build/ava.geojson`(TTB)에 없는 ID만 여기서 더한다. 데이터 업로드 없이 코드 배포로 반영된다.
- **미수록 5곳**: [TTB 목록](https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/list-of-avas)(2026-12-16 기준 281곳) 가운데 원본에 아직 없는 Tryon Foothills(2025-09-29), Nashoba Valley·Nine Lakes of East Tennessee(2026-03-24), Columbia Hills(2026-08-17), Conneaut Creek(2026-12-07). 경계를 추정하지 않고 비워 둔다.
- 지형: `uv run scripts/build_ava_terrain.py --regions paso-robles santa-barbara walla-walla finger-lakes --source s3 --output <새 폴더>` → `go run ./cmd/terrain-archives -input <폴더> <산지>`. 기존 산지의 `ava-elevation.json`과 합쳐 업로드해야 3D가 켜지며, 그전에는 3D 버튼이 비활성이다. 왈라왈라만 실제 원본으로 끝까지 만들어 확인했다(434타일, 평균 320m).
- `us-ava` 지형: `go run ./cmd/great-southern-terrain us-ava` → `.data/build/us-ava-terrain.pmtiles`(Mapzen Terrarium, 미국 본토 z5–9 전체 + AVA 주변 z10). 나머지 확대 줌은 상위 타일로 보간한다. 하와이 AVA는 범위 밖이다. R2에 올린 뒤 코드를 배포한다.
- 브라우저 검사: `CHROME=… node web/scripts/us-ava.mjs [baseURL]`. 이 산지들의 생산자·와인·포도밭은 아직 없다.

미국 생산자 카탈로그(2026-10-19 로컬): 기본 등록 998곳(나파 526·소노마 121·윌래밋 351), 와인 확보 21곳·111종, 그중 78종은 이름 있는 밭과 연결된다. 생산자 탐색 지역과 포도 원산지는 별개이므로 미국 생산자는 다른 지원 미국 산지의 AVA·밭을 연결할 수 있으며, 밭의 원래 지역은 보존한다. 수집 범위와 공식 출처는 `docs/us-producers-2026-10-19.json` 및 `docs/us-content-2026-10-19.md`. 검증은 `CHROME=… node web/scripts/us-producers.mjs [baseURL]`.

미국 공식 명부 확대: Napa Valley Vintners 524행, Sonoma County Vintners 127행, Oregon Wine Board 윌래밋 필터 429행을 검토해 977개 기본 항목을 추가했다. 중복 33행은 기존 항목에 대응하고, 시음장·행사·복합 브랜드 등 70행은 보류했다. 독립 양조장 998곳이나 전수 조사를 뜻하지 않는다. 이름·협회 제공 공식 사이트·출처만 추가했으며 신규 좌표·뀌베는 없다. 탐색 지역은 명부 소속이지 소재지·소유권의 증거가 아니다. 원본 해시와 항목별 처리 결과는 `docs/us-producer-directory-2026-10-19.json`, 재현 도구는 `scripts/import_us_producer_directories.py`, API·화면 검사는 `web/scripts/us-directory.mjs`. 기존 콘텐츠를 보존하며 운영 미배포.

## 미국 상세 콘텐츠 후속 보강
2026-10-19 로컬 후속분: Senses·Shea·Bethel Heights·Corison·Spottswoode 5곳에 공식 카탈로그 기반 54종을 추가했다. 미국 기본 등록 998개 중 와인 확보 26곳·165종, 이름 있는 밭 159곳(16곳 추가). 출처와 생산자별 건수는 `docs/us-enrichment-2026-10-19.json`, 회귀 검사는 `web/scripts/us-enrichment.mjs`. 과거 뀌베도 포함하며 현재 판매 목록이나 빈티지별 고정 배합을 뜻하지 않는다. 신규 좌표·경계 없음. 생산자 소개·나머지 972개 생산자 와인·하위 블록 경계는 미완료, 운영 미배포.

### 미국 후속 검증 (2026-10-19, 로컬)

- 최신 콘텐츠 합계: 기본 생산자/브랜드 항목 999개, 와인 확보 33곳·224종, 이름 있는 밭 176곳·설명 37곳. 이번 추가는 7곳의 와인 59종, 밭 이름 17곳, 설명 6곳이다. 출처/범위: `docs/us-content-wave3-2026-10-19.json`. 나머지 966개 항목의 와인 및 전체 생산자 소개는 미완료다. 현재 판매 전수 목록·독립 와이너리 수를 뜻하지 않으며 새 좌표·경계는 추정하지 않았다.
- 범례는 선택한 산지가 아닌 실제 렌더링된 경계·포도밭·토양·생산자 레이어를 따른다. `web/scripts/visible-legends.mjs`로 산지 선택을 유지한 지도 이동 및 토글을 검사한다. 배경 공급자 자동 전환은 별도 미완료다.
- 소노마 DEM 재현: `uv run scripts/build_ava_terrain.py --regions sonoma --output .tmp/sonoma-terrain-v2`. 원본은 USGS 3DEP 1/3 arc-second, 100m 표본 통계, 표시 줌 5–13. 19 AVA 전체에서 유효 표본 비율 99.9% 이상을 요구하며 통계에 보간 NoData를 넣지 않는다. 표시 범위 바깥 NoData는 가장자리 보간, 완전히 비어 있는 타일은 상위 타일의 표시용 보간을 이어 받는다. 해당 구간은 실측 고도가 아니다.
- 기존 나파/윌래밋 데이터를 보존하고 소노마 타일 폴더·고도 메타데이터만 로컬 병합했다. 지역별 재생성은 새 출력 폴더에서 검증한 후 병합한다. 소노마 버전 마커는 `.data/build/ava-terrain/sonoma/version.txt`에 보관한다. 카르네로스 통계와 줌13 중첩 타일 4개가 나파와 동일함을 확인했다.
- 정적 검사: `scripts/staticcheck.sh ./...` (Go 1.25 호환 v0.7.0 고정). 실행 파일은 `.tmp/tools`에 설치하며 기존 전역 설치를 바꾸지 않는다. CI와 같은 조건으로 확인하려면 `GOTOOLCHAIN=local ./scripts/check.sh`를 실행한다.
- 브라우저: `us-content-wave3.mjs`, `sonoma.mjs`, `visible-legends.mjs`. 운영 배포는 하지 않았다.

## 배포 버전 확인

- 페이지와 지도 탐색 메뉴 하단의 **빌드 SHA**를 선택·복사하거나 링크를 열면 운영 코드를 식별할 수 있다.
- `GET /api/version`: `commit`(전체 SHA), `built_at`(UTC 빌드 시각), `data_version`(시작 시 실제 로드한 데이터 디렉터리 버전). 로컬 기본 빌드는 `local`, 시각은 빈 문자열, 기본 데이터는 `build`로 표시한다.
- `deploy/release.sh`는 깨끗한 `master`에서만 실행되며 빌드에 SHA·시각을 주입한다. 미커밋 우회 배포는 지원하지 않는다.
- 코드 배포 헬스 체크 성공 후 서버 `/srv/winemap/releases/deployments.log`에 UTC 빌드 시각, 이전 코드 경로, 신규 전체 SHA, 이전 데이터 경로, 신규 데이터 경로를 한 줄씩 남긴다. CDN 무효화·브라우저 검증 성공까지 보장하는 기록은 아니며 그 결과는 별도 릴리즈 문서에 남긴다. 기존 과거 배포·단독 데이터 전환 기록은 소급 생성하지 않는다.

### 2026-10-20 산지 데이터 수정

- 코트 드 본 7개 마을 AOC의 동일 도형을 명칭 변형 간 한 번만 합쳐 면적 이중 집계와 지형 표본 상쇄를 수정했다.
- Sainte-Foy Côtes de Bordeaux는 공식 명칭·출처를 검색과 상세에 추가한다. 경계가 없어 면적·중심점·bbox는 생성하지 않는다.
- 부르고뉴 지질·리외디 연결을 함께 재생성한다. 론·샴파뉴·미국의 기존 운영 데이터는 보존한다.

## 프리오랏 (로컬 구현, 운영 미배포)

- DOQ Priorat 공식 사이트가 연결한 GIS에서 12개 **와인 마을 구역**을 가져온다. 행정 경계·개별 포도밭·소유 경계가 아니다. 다른 산지를 선택한 채 이동해도 표시하며, 색상은 마을 구분이지 품질 등급이 아니다.
- 공통 검색·상세·저장·공유, 한국어·영어, ICGC 5 m Terrain RGB 3D를 연결한다. 지형은 로컬 PMTiles에서 읽는다. 경사·향·단면은 아직 지원하지 않는다. 이름 있는 지역인 파라헤 469개의 경계·단일 라벨은 줌 13.5 이상에서 표시한다. 전체 보기에서는 마을을 우선하고 파라헤 라벨 간격을 확보한다. 파라헤는 개별 밭 이름·생산자 소유 경계가 아니다. 개별 포도 재배 필지 5,188개는 공통 viewport API로 현재 화면 범위를 불러오며, 데이터의 `min_display_zoom: 15`에 따라 줌 15 이상에서만 표시한다. 다른 산지의 기존 표시 배율은 유지한다. 필지명 필드는 등록 코드이므로 밭 이름으로 노출하지 않는다.
- 공식 디렉터리 114곳 모두 출처 있는 한영 생산자 소개를 제공하며, 111곳에서 확인한 와인 474종을 수록했다(2026-10-21 조사). 3곳은 검증 가능한 와인 목록을 찾지 못해 비워 두었다. 총 107곳의 대표 위치를 연결했다(GIS 70 + DOQ Google 마커 33 + 관광청이 연결한 Google 장소 좌표 3 + 관광청 지도점 1). 7곳은 위치 미확인이다. 지도 중심을 장소 좌표로 대체하지 않았으며, 실측 GPS·방문 입구·밭 위치를 보장하지 않는다. 와인은 현재 판매 중인 전체 목록을 뜻하지 않는다. 명시된 마을 원산지만 연결하며 이름으로 필지 소유 관계를 추정하지 않았다. 항목별 출처·미확인 사항은 `docs/priorat-content-research-2026-10-21.json`에 기록했다.
- 경계 출처: https://gis2.moval.es/doqpriorat/visor/ (공식 사이트 https://www.doqpriorat.org/en/map/ 에서 연결). 공식 사이트 일반 약관에 권리 유보가 있어 공개 라이선스로 표시하지 않는다. 2026-10-21 사용자의 사용 동의 확인에 근거해 연결했으며, 별도 허가 문서·범위는 독립적으로 검증하지 않았다. ICGC 자료의 CC BY 4.0과 DOQ 경계의 사용 근거는 별개다.
- 고도 연결은 ICGC 공식 MapLibre 예제 https://openicgc.github.io/exemples/maplibre/icgc-terrain-rgb-maplibre-map.html 를 따른다(원본 512 px, Mapbox RGB를 Terrarium으로 변환, z14까지 저장하고 z16까지 확대). 원본 DEM 자체를 다운로드하거나 필지별 통계를 산출한 것은 아니다.

```sh
mkdir -p .data/raw/priorat
curl --fail --location --max-time 60 \
  'https://gis2.moval.es/wfs/doqpriorat?service=WFS&version=1.1.0&request=GetFeature&typeName=fes:winevillage&srsName=EPSG:4326&maxFeatures=12' \
  -o .data/raw/priorat/winevillages.gml
python3 scripts/build_priorat.py .data/raw/priorat/winevillages.gml --accessed 2026-10-21
python3 scripts/test_priorat.py
CHROME=<chrome-headless-shell 경로> node web/scripts/priorat.mjs http://127.0.0.1:8090
```

확인일은 실제 다운로드 날짜로 지정한다. GML의 위도·경도 순서를 변환하고 12개 마을과 469개 파라헤의 고유 ID·닫힌 링·좌표 범위를 검사한다. 파라헤 원본은 `.data/raw/priorat/rurallocation.json`이며 `msGeometry,gid,name`만 수집한다. 필지 5,188개의 `rural_lo`와 파라헤 `name`이 정확히 일치함을 확인해 `locality_id`로 연결한다. 유사 이름·거리·소유 관계로 추정하지 않는다. 필지 상세의 파라헤 버튼과 검색·저장·공유로 이동할 수 있다. 서버가 가장 큰 polygon 내부에 단일 라벨 지점을 계산한다. `priorat.json`은 배포 데이터이며, 해당 마을을 참조하는 콘텐츠보다 먼저 서버에 준비되어야 한다. **이 작업은 운영 데이터 업로드·코드 배포를 수행하지 않았다.**

필지·생산자 확장 재생성: `python3 scripts/build_priorat_parcels.py --accessed 2026-10-21`, `python3 scripts/import_priorat_producers.py`. 원본은 `.data/raw/priorat/parcel.json`·`storehouse.json`, 공식 디렉터리 HTML은 `directory/`에 보관한다. WFS GeoJSON outputFormat은 `application/json; subtype=geojson`이며 필지는 `msGeometry,gid,name,rural_lo,county`, 셀러는 `msGeometry,gid,name,website,street`만 요청한다. 새 snapshot 갱신 시 원본·확인일·건수를 함께 검토한다. 필지 산출물 `.data/build/us-vineyards/priorat.geojson`은 기존 공통 필지 전송 경로를 사용하며 미국 자료로 분류하지 않는다.

### 프리오랏 5단계 분류 조사 자료 (2026-10-21)

- `docs/priorat-classification-research-2026-10-21.json`: 등급·출처·기준일·결측·면적 차이 대장. 로컬 지도·검색·상세에 반영, 운영 미배포.
- `.data/raw/priorat/classification/`: 2022년 공식 상위 등급 명부 2개, 2024년 지적 필지-마을/파라헤 대조표 2개, 공식 DOQ 외곽/제외 구역 WMS PNG와 좌표 월드 파일.
- `.data/build/priorat-classification/`: 마을 12개·파라헤 469개 원산 구역 GeoJSON, 상위 6개 밭의 명부 코드 92개 중 정확히 일치한 88개 필지 GeoJSON. 4개 코드는 미일치하며 임의 보정하지 않았다.
- 상위 등급 명부는 **2022-06-01 snapshot**이다. 현행 전체 명부나 현재 인증 경계로 단정하지 않는다. 원본 GIS의 유효하지 않은 도형 20개는 원형 보존·표시했으며 자동 보정하지 않았다. 모든 코드가 일치하는 밭도 등록 면적과 GIS 면적 차이를 별도로 기록한다.
- 1단계 외곽/제외 구역은 공식 래스터만 확보했다. 마을 합집합을 법적 DOQ 경계로 대체하지 않는다. 2·3단계 지리 구역 자체가 개별 와인의 인증 증거는 아니다.
- 재생성: `uv run --with pymupdf --with shapely --with pyproj python scripts/collect_priorat_classification.py`; 검증: 같은 환경에서 `python scripts/test_priorat_classification.py`.

- 지도용 변환: `uv run --with shapely --with pyproj python scripts/build_priorat_classification.py`. `display.json`과 PNG 2개가 서버에 필요하다. 원본 오류 도형 20개는 면 대신 점선만 표시하며, 빠진 4개 필지는 만들지 않는다. 상위 6개 밭은 검색·공유·상세와 6개 와인 원산지 링크로 연결했다. 개별 와인의 모든 빈티지가 해당 등급이라는 뜻은 아니다. DOQ 상세에 빈티지별 생산자 확인 자료와 미확정 Les Aubaguetes도 구분해 표시한다.

#### 리베라 델 두에로 (로컬 초기 데이터)
`docs/ribera-research-2026-10-21.json`에 원본과 검증 범위를 기록했다.
ITACyL 2020 DO 경계는 `web/public/data/ribera-boundary.geojson`에 있으며,
산지 선택과 무관하게 표시한다. 숙성 표현을 밭 품질 등급으로 사용하지 않는다.
공식 명부 302개를 공통 생산자 데이터에 연결했고, 공식 지도 좌표 272개 중
2020 경계 밖 27개는 위치 표시를 보류했다(오류·부적격 판정 아님).
나머지 30개는 좌표가 없다. 245개 표시 좌표도 독립 GPS 검증은 하지 않았다.
공식 상세 301개에서 주소와 등록 브랜드 1,537건을 연결했다. 브랜드는 `record_kind: brand`,
`colour: unknown`으로 구분하며 빈티지별 뀌베·색상·숙성 정보를 추정하지 않는다.
상세 1개는 원본 확인 실패로 보류했다.
82개 지방자치단체의 SIGPAC 행정 참고 경계는 점선으로, SIGPAC 2025의
포도 재배 구획(VI) 69,644개는 줌 13부터 화면 범위에 한해 표시한다.
행정 경계는 118개 DO 지리 단위의 경계가 아니며, 재배 구획은 DO 인증·생산자 소유 경계가 아니다.
2020 DO 경계와 교차하는 원래 구획을 보존했다(잘라내지 않음).
잘못된 도형 10개와 기준 경계 밖 748개는 제외했고, VI 외 혼합 용도는 수록하지 않았다.
SIGPAC 코드는 INE 코드와 달라 이름+주로 82개를 대조했다.
좌표 보류 57개는 공식 사이트 구조화 좌표 재조사에서도 추가 근거를 얻지 못했다.
118개 지리 단위의 정확한 개별 경계·밭 고유명·소유 연결·빈티지별 전체 와인 카탈로그는 미확인이다.

```sh
python3 scripts/collect_ribera_directory.py
uv run --with pymupdf python scripts/check_ribera_geography.py
python3 scripts/import_ribera_producers.py
CHROME=<chrome-headless-shell> node web/scripts/ribera.mjs http://127.0.0.1:8099
```

리베라 DO 면을 클릭하면 공식 지리 단위 118개를 검색하고 숙성 구분을 확인할 수 있다.
지리 단위의 개별 경계는 없으므로 이름 목록을 지도 구역으로 오인하지 않게 설명한다.
위성 배경은 모든 줌에서 공통 Esri World Imagery 하나다.
`web/scripts/iberia-overview.mjs`가 광역 배경과 산지 상세를 검사한다.


리베라 보강 재현: `collect_ribera_details.py`, `enrich_ribera_details.py`,
`collect_ribera_sigpac.py`, `build_ribera_sigpac.py`, `build_ribera_municipalities.py`.
각 스크립트의 실행 의존성과 원본 캐시 경로를 따른다. 초기 생산자 importer를 재실행하면
상세 보강을 다시 실행해야 한다. 원본 ZIP은 .data/raw/ribera, 지도 산출물은
.data/build/us-vineyards/ribera.geojson이며 운영에는 아직 업로드하지 않았다.
검증: `web/scripts/ribera-data.mjs` (실제 브랜드·행정 경계·재배 구획 선택과 출처, 새로고침).


2026-10-21 Google Maps 대조 보강: 보류 57개 중 실제 생산자명 54개를 지도 검색했고,
실체가 확인되지 않은 테스트형 명칭 3개는 좌표를 만들지 않았다.
이름·주소/공식 웹사이트·공식 등록 브랜드를 대조한 35개 장소를 추가하여 지도 위치는 280개,
보류는 22개다. 자세한 채택/보류 근거는 `docs/ribera-google-maps-review.json`.
`scripts/import_ribera_google_coordinates.py`는 검토된 장소만 반영하며
Google URL의 !3d/!4d 장소 좌표를 사용한다(@ 뒤 화면 중심은 사용하지 않는다).
기존 245개 좌표와 콘텐츠는 보존한다. Thesaurus는 공식 주소와 같은 Cigales 사업장으로 확인되어
DO 참고 경계 밖의 실제 위치를 그대로 표시한다. 이 위치가 DO 재배 구역임을 뜻하지 않는다.
Google 좌표는 소유자 GPS와 구분하며 화면의 좌표 출처 링크로 확인할 수 있다.
`python scripts/test_ribera_google_coordinates.py`가 검색/카메라 URL 거부를 검사한다.

리베라 실명 밭 콘텐츠(2026-10-21): 공식 자료 기반 14개 밭 카탈로그를 6개 생산자와 양방향 연결했다. 기존 13개 밭과 등록 와인/브랜드 11개의 포도 사용 관계를 유지한다. 추가된 Montecastro는 공식 도면의 모양·진입로·주변 지형을 항공사진과 대조하여 SIGPAC 2025 재배 구획 2개에 연결했다. 이는 전체 밭/소유권/개별 와인의 원료 배합 확인이 아니다. 나머지 13개 밭 위치는 미확인이다. 생산자 → 밭 상세 → 지도 및 역방향, 확인된 와인 관계는 공통 코드로 제공한다. 항목별 근거는 `docs/ribera-vineyard-links-2026-10-21.json`.

전체 302개 생산자에 대한 웹 자료 1차 수집 목록은 `docs/ribera-vineyard-source-inventory.json`이다. 공식 홈페이지/밭 관련 최대 2개 링크를 검사한 연구 후보이며, 실제 밭/위치/소유 관계를 검증한 목록이 아니다. 88개 후보 자료, 142개 공식 사이트 미등록, 30개 접근 실패, 42개 검사 페이지에서 관련 근거 없음. 조사 스크립트는 `scripts/collect_ribera_vineyard_sources.py`이며 후보를 콘텐츠에 자동 반영하지 않는다.

### 미국·이탈리아·스페인 3D 지형 패키징

저장소 루트에서 실행한다. `-input`은 기존 PNG와 메타데이터를 읽을 경로다. 산지 이름은 필요한 것만 지정할 수 있다.

```sh
go run ./cmd/terrain-archives -input .data/build napa sonoma willamette
go run ./cmd/terrain-archives -input .data/build italy
go run ./cmd/terrain-archives ribera rioja galicia
go run ./cmd/terrain-archives -workers 5 priorat
```

- 미국은 `ava-elevation.json`의 범위·개수로 `ava-terrain/{region}/`의 USGS 3DEP 512px PNG를 확인하고 그대로 묶는다(z5–13). USGS에서 다시 받지 않는다.
- 이탈리아는 `italy-terrain/manifest.json`의 네 수집 범위를 각각 0.25° 확장한다. z5–10은 이탈리아 전역, z11–14는 확장한 범위의 합집합이다. INGV TINITALY 1.1 타일을 우선하고 빈 곳은 Mapzen으로 채운다.
- 리베라·리오하는 z5–15, 갈리시아는 z5–14의 Mapzen Terrarium 256px 타일을 저장한다. 프리오랏은 ICGC z6–14를 사용한다. ICGC가 제공하지 않는 z5만 Mapzen을 512px로 확대한다.
- 다운로드한 타일은 `.data/terrain-cache/`에서 검증 후 재사용한다. 실패하면 같은 명령을 다시 실행한다. 전체 범위가 준비돼야 `.data/build/`에서 완성본을 교체한다.
- 서버는 `/tiles/{archive}/{z}/{x}/{y}.png`에서 같은 이름의 PMTiles를 읽는다. 미국은 `ava-terrain-{region}`, 이탈리아 네 산지는 `italy-terrain`, 스페인은 `{region}-terrain`이다. 없는 상세 줌은 z16까지 상위 타일로 보간한다. PNG 디렉터리는 서버에 필요 없다. 기존 데이터만 있는 환경에는 코드를 먼저 배포하지 않는다.

로컬 서버에서 네 산지의 z13 중심 타일을 TINITALY 원본과 바이트 단위로 비교하고 3D 표시를 확인한다. 마지막 인수는 위 `-input` 아래의 PNG 디렉터리로 지정한다.

```sh
CHROME=… node web/scripts/italy-terrain.mjs http://127.0.0.1:8090 .data/build/italy-terrain
```

## 리베라 델 두에로 3D 지형 (로컬 구현)

- `REGIONS.ribera.elevation`에 [Mapzen Terrain Tiles / AWS Open Data](https://registry.opendata.aws/terrain-tiles/)를 연결했다(출처 확인: 2026-10-22). [Terrarium 인코딩](https://github.com/tilezen/joerd/blob/master/docs/formats.md)의 256px PNG, 최대 줌 15를 사용하며 더 확대하면 기존 고도 타일을 확대 표시한다. 확대가 원본 지형의 정밀도를 높이지는 않는다.
- `/tiles/ribera-terrain/{z}/{x}/{y}`에서 로컬 PMTiles를 읽는다. 범위는 두에로 주변 `[-4.6, 41.3, -2.9, 42]`이다.
- 실제 높낮이를 표시하며 기존 지형 과장 배율을 적용한다. [출처 표기](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)는 EU Copernicus EU-DEM·USGS SRTM/GMTED2010·NOAA ETOPO1을 포함한다. 필지별 측량·법적 경계 자료가 아니며 경사 분석·단면도 기능은 활성화하지 않는다.
- 회귀 검사: `CHROME=… node web/scripts/mobile-ribera-3d.mjs http://127.0.0.1:8090`. 모바일 한국어·영어에서 줌 14/16/18의 실제 고도, 3D/2D 터치 전환, 이동, 산지 전환, 새로고침을 검사한다. 실기기 iOS 검증과 운영 배포는 별도다.

## 새 산지 추가 절차

기존 산지 비교 → 분류/표시 계약 → 기본 지도 → 병렬 상세 수집 → 취합 → 지도 위계 → 캐시/성능 → 실제 흐름 검증 순서와 완료 기준은 [새 산지 체크리스트](docs/new-region-checklist.md)를 따른다. 데이터 수집량과 지도 사용성 완료를 구분한다.

### 프랑스 10개 산지 확장 (로컬 구현)

알자스·보졸레·루아르·쥐라·랑그도크·루시용·프로방스·남서부·사부아·코르시카의 183개 명칭 중 INAO 2026-11-30판으로 다시 빌드하면 174개는 지도에, 9개는 검색·상세에만 표시한다. 생산자 1,327곳 중 645곳에 위치가 있다. [추가한 경계·와인](docs/france-gaps-2026-12-15.md) · [최근 핀과 보류 목록](docs/france-gaps-r5-2026-12-26.md). `go run ./cmd/pipeline france -inao <SHP 공통 경로> -out <데이터 디렉터리>`로 `france.json`·`france.pmtiles`를 함께 생성한다. [출처·미확보·검증 기록](docs/france-expansion-2026-11-20.md) · [타일 경량화와 원본 한계](docs/france-tile-qa-2026-11-20.md). 운영 배포는 별도다.

### 바롤로·바르바레스코 포도밭 데이터 범위 (2026-10-22)

사용자 요청으로 두 산지의 일반 포도밭 구역과 Vigna 목록·필지 데이터를 제품에서 제거했다. DOCG·MGA, 생산자 위치·뀌베는 유지한다. `build_italy_vineyards.py`는 키안티 클라시코·에트나만 생성하며, 피에몬테 Vigna 생성기는 제거했다. 이전 조사 문서·원본은 기록용이며 현재 서비스 범위가 아니다. 삭제 건수와 보존 해시는 `docs/piemonte-vineyard-removal-report.json`, 회귀 검사는 `scripts/test_piemonte_vineyard_removal.py`를 참고한다.

### 이탈리아 완료 기준 점검 (2026-10-23)

[산지별 점검·미확보 목록](docs/italy-checklist-audit.md). 바롤로·바르바레스코의 제거한 포도밭 구역은 복구하지 않는다.

[에트나·키안티 출처와 사용 한계](docs/etna-chianti-sources-2026-12-15.md): Az. Colombaio는 ANNCSU Indirizzi Toscana(Agenzia delle Entrate / Istat, CC BY 4.0)의 생산자 연락처 주소점이다. DOCG 내 밭이나 양조장 입구가 아니다.

### 이탈리아 지리 구분 벡터 타일

MGA/UGA/Contrada는 전체 GeoJSON 대신 화면 범위의 서버 MVT를 사용한다. 원본 출처/상세 콘텐츠는 유지한다. 다음 세 아카이브를 **코드 전환 전에** 생성하고 승인된 데이터 배포에 포함해야 한다. 아카이브가 없으면 해당 지도 소스는 404이며 전체 GeoJSON으로 자동 대체하지 않는다.

```sh
for name in piemonte-mga italy-geographical-units etna-contrada-reference; do
  go run ./cmd/pipeline geography -src web/public/data/$name.geojson -out .data/build/geography/$name.pmtiles
done
```

줌7–14, 면/원래 외곽선/라벨 분리, 타일 단순화 및 gzip 응답. 빌드는 임시 파일을 완성한 뒤 원자적으로 교체하며 새 서버 프로세스에서 연다. 원본 SHA256을 PMTiles 메타데이터에 기록한다. 에트나 DOC는 별도의 저배율 근사 개요이며 법정 경계가 아니다.

### 큰 경계 파일 벡터 타일 (1 MB 초과 GeoJSON)

`web/src/map/tileOrigin.ts`의 `BOUNDARY_TILES`에 있는 파일은 `web/public/data/<이름>.geojson`을 원본으로 두고 최상위 아카이브 `<이름>.pmtiles`로도 만든다. 지도는 화면이 가까워지면 `/tiles/<이름>/tile.json`을 한 번 묻고, 아카이브가 있으면 타일을, 없거나 응답이 실패하면 GeoJSON을 쓴다. 그래서 코드 배포와 업로드의 순서는 상관없고, 업로드하면 새로 여는 화면부터 타일로 바뀐다. GeoJSON을 고치면 아카이브도 다시 만들어 올린다.

```sh
for name in niederoesterreich-rieden burgenland-rieden adelaide-hills-geology; do
  go run ./cmd/pipeline geography -src web/public/data/$name.geojson -out .data/build/$name.pmtiles
done
go run ./cmd/pipeline geography -minzoom 6 -src web/public/data/bordeaux-appellations.geojson -out .data/build/bordeaux-appellations.pmtiles
go run ./cmd/pipeline geography -minzoom 3 -src web/public/data/tasmania.geojson -out .data/build/tasmania.pmtiles
```

로컬 `?debug&benchmark`에서만 성능 검사 패널이 나타난다. 4개 산지 2D/3D 각3회 렌더 FPS·main-thread JS heap을 측정하고 화면에 JSON을 제공한다. 측정 JSON을 `.tmp/italy-performance-before.json`, `.tmp/italy-performance-after.json`에 저장한 뒤 `python3 scripts/measure_italy_tiles.py`로 로컬 타일 표본을 비교한다. 결과와 한계: `docs/italy-performance-round5.json`. 운영 배포·실기기 성능 보증을 의미하지 않는다.

### 위치 표시·메모와 짧은 공유 링크

- 오른쪽 핀 모양 **위치 표시** 버튼 → 지도에서 위치 선택으로 제목 없는 마커가 즉시 저장된다. 마커를 눌러 메모창을 열며 제목·메모는 모두 선택사항이다. 버튼을 다시 누르거나 취소·Escape로 위치 선택을 끝낼 수 있다. 지도 우클릭(모바일은 길게 누르기) → **이 위치에 마커 추가**도 보조 경로로 유지한다. 키보드는 지도에 포커스 후 Shift+F10으로 지도 중심에 추가할 수 있다. 작은 핀을 선택하면 데스크톱 왼쪽 패널/모바일 하단 시트에서 메모를 편집하고 하단 삭제 버튼으로 지울 수 있다. 저장 후 옵션 메뉴에서 수정·이동·삭제할 수도 있다. 개인 표시(최대 50개, 제목 80자·메모 2,000자)는 `winegis.annotations.v1` localStorage에 남는다.
- **장면 저장·공유 → 링크 복사**는 카메라·레이어·선택 대상·현재 위치 표시와 메모를 서버에 불변 사본으로 저장한다. `/s/<16자 무작위 ID>`를 받은 사람은 로그인 없이 읽을 수 있다. 이후 개인 수정은 기존 공유본을 바꾸지 않는다. 공유본은 개인 표시를 덮어쓰지 않으며 기존 긴 `?scene=...` 링크도 읽는다.
- `POST /api/shares` JSON `{query: "?scene=...&view=...&lang=..."}` → 201 `{id}`; `GET /api/shares/{id}` → `{query}`. IP당 하루 50회, 전체 하루 500회 생성 제한(메모리, 서버 재시작 시 초기화). 본문 최대 1.3 MB. 디렉터리 목록·수정 API는 없다. 제목·메모·공유 식별자는 GA로 보내지 않는다.
- 로컬 서버 `-share-dir .data/shares`(기본값), 운영 `/srv/winemap/shares`는 릴리스와 분리한다. 공유 사본은 자동 만료하지 않는다. 링크를 아는 누구나 접근하므로 민감한 정보를 넣지 않도록 UI에 알린다. 삭제 요청 처리 시 서버의 해당 공유 파일을 삭제해야 한다(별도 운영 승인 필요).
- 기존 서버에서 승인 후 `deploy/prepare-shares.sh`로 저장 디렉터리와 systemd drop-in을 준비하고 새 바이너리를 배포한다. 준비 스크립트는 재시작하지 않는다. 이전 바이너리로 복구할 때는 shares.conf만 제거하고 daemon-reload 후 재시작한다. 공유 디렉터리는 보존한다.
- CloudFront `/api/shares*` POST 허용·캐시 비활성화가 필요하다. IAM·S3 백업·user_data 변경은 포함하지 않는다. 기존 Terraform drift 때문에 EC2 교체가 나오는 전체 apply는 하지 않는다.
- 공유 사본은 기존 서버 디스크에만 저장한다. 일반 코드 배포에는 유지되지만 디스크 손실 시 복구할 수 없다. 백업은 별도 설계·승인 대상이다.
- 로컬 회귀: `go test ./internal/share`, `cd web && npx vitest run src/annotations.test.ts src/scenes.test.ts src/locale.test.ts src/analytics.test.ts`; `CHROME=... node web/scripts/annotations.mjs http://127.0.0.1:18094`.

### GA 측정 v3 (로컬 구현, 운영 적용 별도)

- `share_create`: `start/success/error`. 서버에 새 사본 생성 시에만 기록. `share_copy`: `success/error`; 클립보드 실패 후 수동 복사는 추정하지 않는다. 기존 `scene_action(action=share)`는 v3부터 이 두 이벤트로 분리한다.
- `share_open`: 짧은 링크의 `start/success/error`는 사본 조회·검증 결과다. 기존 긴 링크는 로컬 해석 `success/error`. `shared_map_ready`: 지도 스타일·타일 안정화 `success/error`(최대 30초 대기). 상세 패널 전체 데이터 로딩 완료를 뜻하지 않는다.
- `annotation_action`: `action=create/update/delete/open`, `result=success/error`. 저장 성공은 localStorage 쓰기 완료이며, `open`은 메모 화면을 연 것일 뿐 읽음 증명이 아니다. `pin_count_bucket=0|1|2-5|6-20|21-50`; 제목·메모·좌표·핀/공유 ID를 전송하지 않는다.
- `scene_action(action=load)`: `requested/success/error/cancelled`; 성공은 저장 장면 적용 후 지도 안정화 완료.
- 선택·산지·3D·분석·레이어 변경은 `interaction_source=user|initial|shared_link|saved_scene|film`으로 직접 조작과 자동 복원을 구분한다. 직접 탐색 분석은 `user`로 필터한다. 공유 메모 열기의 `shared_link`는 공유본 맥락을 뜻한다.
- 공유 생성/복사와 수신자 열기는 서로 다른 사용자 집단의 집계이며 공유 ID로 연결하지 않는다. 새 이벤트/파라미터는 `measurement_version=3`부터 해석한다.
- 신규 맞춤 측정기준 3개는 `deploy/ga_setup.py`에 포함했다. 운영 등록·향상된 측정 설정 확인 및 GA 실수신 확인은 별도 승인 후 진행한다. 등록 전 과거 데이터가 소급 구성된다고 가정하지 않는다.
- 회귀 검사는 `CHROME=... node web/scripts/ga-sharing.mjs http://127.0.0.1:18094`. 브라우저의 `winegis.com` 요청을 전부 로컬 서버 응답으로 대체하고 Google 태그/수집 요청을 차단하여 운영 트래픽 없이 production gate와 dataLayer 계약을 검사한다. 실제 GA 수신 검사를 대신하지 않는다.

### 검색용 한국어·영어 산지 페이지

- 지도의 모든 산지에 `/{fr,it,es,en,ja,ko}/regions/{slug}` 안내 페이지가 있다(부르고뉴·바롤로·나파 등 기존 8곳에 알자스·보졸레·루아르·쥐라·랑그도크·루시옹·프로방스·남서부·사부아·코르시카·바르바레스코·키안티 클라시코·에트나·프리오랏·리베라 델 두에로를 더한 23곳). 페이지 제공과 검색엔진의 실제 색인·노출 완료는 별개다.
- 기존 Vite SEO 플러그인이 React 서버 렌더러로 본문까지 HTML로 생성한다. 지도 앱 JS는 싣지 않으며 언어별 URL이 문서 언어를 결정한다. 새 프레임워크·인프라는 추가하지 않는다.
- 본문은 `web/src/locales/regionGuides.{fr,it,es,en,ja,ko}.json`, 출처·경로는 `web/src/pages/regionGuides.ts`, 레이아웃은 `RegionGuide.tsx`에서 관리한다. 개인 공유 메모는 산지 콘텐츠에 포함하지 않는다. 수치·지명은 저장소의 데이터·출처 문서에서 확인되는 것만 쓴다.
- 각 페이지의 self canonical·6개 언어·x-default hreflang·제목·설명을 생성하고 사이트맵(`xhtml:link` 대체 URL 포함)에 추가한다. 홈(`/`)은 언어별 URL이 없어 자기 참조 en·x-default만 둔다.
- 품질 기준(`web/guideQuality.ts`, `seo.test.ts`가 강제): 섹션 3개 이상, 본문 길이(fr/it/es/en 800·ja/ko 350자) 이상, 출처 2개 이상, 지도에 이름이 표시되는 지역 4곳 이상(기존 8곳은 이미 검토·공개되어 면제). 독일 핵심 8개 산지와 이탈리아 6개 산지(볼게리·몬탈치노·코넬리아노 발도비아데네·프란차코르타·소아베·몬테풀치아노)는 외곽선을 한두 개만 그리지만 소유자 승인으로 표시 지역 기준만 1곳으로 낮춘다(`SINGLE_OUTLINE_REGIONS`). 미달 페이지는 `hold`로 표시되어 `noindex,follow`·hreflang 없음·사이트맵/링크 목록 제외로 생성만 된다. 현재 `hold` 목록은 `web/seo.test.ts`가 고정한다.
- 지도 버튼은 `/?lang=…&region=…`로 해당 산지를 열며 저장된 배경 설정을 유지한다. 공유 장면·객체 링크가 있으면 해당 링크가 우선한다. 개인 공유 링크는 사이트맵에서 제외하고 짧은 링크와 기존 scene 링크 모두 HTTP noindex를 반환한다.
- 정적 산지 페이지에는 GA 로더(`/google-tag.js`)만 들어가고 지도 앱 JS는 없다. 지도에 들어온 이후의 기존 GA 측정은 유지하며, 랜딩 페이지 전환 측정은 별도 범위다.
- 검증: `cd web && npm run build && npx vitest run seo.test.ts src/locale.test.ts src/scenes.test.ts`; 서버 route 테스트와 `CHROME=… node web/scripts/seo-guides.mjs http://127.0.0.1:8090`. 서버를 다시 빌드·시작해야 새 URL을 제공한다.
- 검색 관리자 실제 진단과 한계는 `docs/seo-audit-2026-10-27.json`. 배포 후 사이트맵 수집·색인 상태를 확인하며, 광고·블로그 게시·검색 순위 상승을 이번 구현의 완료로 주장하지 않는다.


### 지원 언어와 최초 방문 언어

- 지도 UI·콘텐츠 번역과 산지/생산자 정적 안내 페이지에 일본어(`ja`), 프랑스어(`fr`), 이탈리아어(`it`), 스페인어(`es`)를 제공한다. 원어 지명·생산자명·출처는 유지한다. 번역 카탈로그는 `web/src/locales/{fr,it,es,en,ja,ko}.json` 및 `{regionGuides,entityGuides,legal}.{fr,it,es,en,ja,ko}.json`이다. 비즈니스·온보딩 페이지는 영어·한국어만 있다.
- 지도·일반 페이지의 우선순위는 유효한 URL `lang` → 브라우저에 저장된 `winegis.language` → 브라우저가 선호하는 지원 언어 → 최초 접속 국가다. 국가는 지원 언어가 하나도 없는 브라우저에만 쓰며 한국(`KR`)은 한국어, 일본(`JP`)은 일본어, 그 외·확인 불가·조회 실패는 영어다.
- 최초 자동 선택도 저장하므로 이후 국가가 달라져도 언어는 유지된다. 사용자는 언제든 직접 변경할 수 있다. 브라우저 저장소를 삭제하거나 사용할 수 없으면 새 방문처럼 판별한다. `/{lang}/` 정적 안내는 URL 언어를 유지한다. 공유 장면에 지정된 언어는 기존대로 개인 언어 설정을 덮어쓰지 않는다.
- `GET /api/locale`는 CloudFront의 `CloudFront-Viewer-Country`와 `Accept-Language`에서 고른 지원 언어를 반환한다. 현재 CloudFront 정책은 국가 헤더만 전달하므로 운영에서는 서버가 `Accept-Language`를 받지 못하며, 클라이언트가 같은 값인 `navigator.languages`로 판별한다. `private, no-store`이며 국가/IP를 저장하지 않는다. 전용 CloudFront behavior는 캐시를 끄고 국가 헤더만 origin에 전달한다. 지도·타일 캐시 정책은 그대로다. 위치 권한이나 외부 IP 조회 서비스는 사용하지 않는다.
- 운영에서는 코드 배포와 `deploy/terraform/cloudfront.tf`의 전용 behavior/origin request policy 반영이 모두 필요하다. Terraform plan 확인·별도 운영 변경 승인을 거쳐야 하며, 로컬 구현만으로 실제 접속 국가 판별이 배포된 것은 아니다. 국가 헤더 없는 로컬 접속은 브라우저 언어만 따른다.
- 브라우저 언어·국가 판별/재방문/일본어 회귀: `CHROME=… node web/scripts/language-country.mjs http://127.0.0.1:8090`. 국가 값은 브라우저 검사에서 주입하며 실제 CloudFront IP 판별 검증과 구분한다.

### 부르고뉴 콘텐츠 보강 (2026-11-06, 로컬)

- 생산자 8곳·와인 106개, 공식 주소를 BAN으로 지오코딩한 좌표 20곳, 지명 이야기 13건, 모노폴 선언 4건을 추가하고 기존 Droin 와인 10개의 밭 연결을 구체화했다. 새 이야기·한계 문구는 한국어·영어·일본어로 제공한다.
- 부르고뉴 등록 생산자 134곳·와인 1,771개. 좌표 없는 생산자는 102곳이다. 같은 기존 로컬 인덱스의 프리미에 크뤼 명칭 645개 중 와인의 직접 참조가 없는 항목은 406개에서 368개로 감소했다. 별칭·상위 AOC 확장 연결을 포함한 화면 집계나 전체 산지의 완성도를 뜻하지 않는다.
- 출처와 보류 사유는 `docs/burgundy-enrichment-2026-11-06.json`. BAN 좌표는 공식 주소의 지오코딩 결과이며 실측 출입구·밭 좌표가 아니다. 빈티지 자료는 현재 판매를 보장하지 않으며 모노폴 선언은 등기 소유자 수·소유 경계를 확인한 것이 아니다.
- 샤블리 파이프라인을 별도 출력 경로에서 재검증했다. 현재 코드로 37개 명칭(INAO 10·추정 27)을 생성하며 3개는 근거 부족으로 제외한다. 기존 `.data/build`와 운영 데이터는 바꾸지 않았다. 투어·마을 카드는 이번에 변경하지 않았다.
- 회귀 검사: `cd web && npx vitest run src/burgundy-enrichment.test.ts src/locale.test.ts`; 최신 웹 빌드와 콘텐츠를 제공하는 로컬 서버에서 `CHROME=… node web/scripts/burgundy-enrichment.mjs http://127.0.0.1:8097`.

### 부르고뉴 공식 생산자 명부 전수 대조 (2026-11-07, 운영 반영)

- BIVB 공개 생산자·네고시앙·협동조합 목록과 Bourgogne Maps를 합친 **고유 출처 ID 1,344건**을 대조했다. 상세 1,343건을 읽었으며 1건은 일반 목록으로 리다이렉트되어 공식 목록에 명시된 이름·마을만 등록했다. 법적 사업자 명부나 부르고뉴의 모든 실재 생산자를 망라한 조사라는 뜻은 아니다.
- 기존 생산자 63곳을 재사용하고 동일 생산자의 중복·판매장 항목 20건을 통합하여 **1,140곳 추가, 총 1,274곳**이다. 이번 명부에 없는 기존 71곳도 삭제하지 않았다. 신규 좌표 1,138곳은 공식 명부의 대표 위치이며 출입구·밭·소유 경계를 보장하지 않는다.
- 제외 121건: 부르고뉴 소속 미확인 타 산지 항목 98, 별도 생산자가 아닌 판매·관광 시설 21, 테스트 데이터 1, 기본 정체성 정보 부족 1. 항목별 결정·출처 URL·원문 해시·중복 연결은 `docs/burgundy-directory-2026-11-07.json`에 남겼다. 주소가 다른 사업장이나 같은 그룹의 사이트를 쓴다는 이유만으로 별도 도멘을 합치지 않았다.
- 새 항목은 명부 기본 정보이며 **와인 목록은 비워 두었다**. 기존 와인 1,771개·좌표·이름은 보존하고, 기존 생산자에는 대조한 명부 출처와 확인한 검색 별칭만 추가했다. 명부의 AOC 목록으로 개별 와인이나 소유 관계를 만들어 넣지 않았다. 카탈로그 미등록 안내는 한·영·일로 제공한다.
- 오프라인 재적용: `python3 scripts/import_burgundy_directory.py`(미리보기), 검토 후 `--apply`. 재실행해도 생산자를 중복 추가하지 않는다. 검사: `python3 -m unittest discover -s scripts -p test_import_burgundy_directory.py -v`, 로컬 서버에서 `CHROME=… node web/scripts/burgundy-directory.mjs http://127.0.0.1:8097`.

- 부르고뉴 보강 운영 배포: `eb2c6cb4a858` (2026-11-07). 지도 데이터는 유지했으며 실제 검증·한계는 `docs/releases/2026-11-07-burgundy.md`에 기록했다.

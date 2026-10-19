# wine-map

부르고뉴·보르도·론 와인 산지 및 샴파뉴 지적 필지 지도. Go 데이터 파이프라인·서버 + MapLibre 웹.

## 언어 지원

- 한국어·영어: 언어 버튼, URL `?lang=ko|en`, 저장한 선택, 브라우저 언어 순으로 결정한다(명시 선택이 최우선). 그 외 브라우저 언어는 영어로 시작한다. 전환 시 지도와 선택 항목을 다시 만들지 않는다.
- `web/src/locale.ts`가 언어 상태와 표시 문자열 번역을 담당한다. `web/src/locales/en.json`은 한국어 원문을 키로 쓰며, `ko.json`은 기존 영어 주의사항을 한국어로 제공한다. API 원본·출처 URL·프랑스어 고유명사·지도 ID는 변경하지 않는다.
- 숫자·이름을 포함한 서버 설명은 `{0}`, `{1}` 자리표시자 메시지로 번역한다. 원문 설명을 변경하면 해당 번역과 회귀 테스트도 함께 수정한다. 새 언어는 카탈로그를 추가하고 `LANGUAGES` 및 타입 검사되는 `catalogs`에 등록한다.
- UI뿐 아니라 마을·역사·어원·투어·와인 주의사항의 번역을 유지한다. 외부 수집 양식은 동일하며 새 콘텐츠의 검수 과정에 번역을 포함한다. 누락된 원문을 감추지 않으며 번역 누락 검사를 통과하기 전에는 영어 지원 완료로 취급하지 않는다.
- `npm test`는 콘텐츠 번역 누락과 언어 선택·설명 치환을 검사한다. `CHROME=… node web/scripts/language.mjs`는 실제 브라우저의 언어 전환·선택 유지·출처·페이지·모바일을 검사한다. 기존 브라우저 스크립트의 기본 언어는 한국어다.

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
- 보르도 등급 샤토 (`raw/bordeaux/chateaux.json`, 191곳: 1855 메독 61·소테른 27, 생테밀리옹 2022 85+자진 탈퇴 4, 그라브 14) — 이름·등급은 fr.wikipedia 목록(사실만 사용), 좌표 `coord_src`: Wikidata P625(CC0) 126, IGN BD TOPO 지명(Licence Ouverte) 39, BAN 주소 지오코딩(샤토 공식 주소, Licence Ouverte) 16, 샤토 공식 사이트 GPS 1, OpenStreetMap(ODbL) 3(Barde-Haut·Laniote·Rochebelle, 대체 출처 없음), 미확인 6(+Mangot 좌표는 산지 밖이라 빌드에서 버림). OSM 3곳 때문에 '© OpenStreetMap contributors' 표기와 이 좌표 파일의 ODbL 공개가 필요하다. Google Maps 좌표는 약관상 쓰지 않는다. 수집: `scripts/fetch_chateaux.py` -> `resolve_chateaux.py` -> `resolve_chateaux_osm.py` -> `apply_chateau_coords.py`(수작업 조사 결과 반영, 근거는 `coord_evidence`)

```sh
export TMPDIR="$PWD/.tmp"
go run ./cmd/pipeline dem     # ASC -> .data/build/dem/*.bin (int16 dm, 부서 경계 타일 병합)
go run ./cmd/pipeline build   # -> .data/build/{climats.json,climats.pmtiles,terrain.pmtiles}
go test ./...                 # 빌드 결과 검증 포함 (결과 없으면 skip)
go run ./cmd/pipeline extras  # -> geology·lieuxdits·hydro·bordeaux (.json/.pmtiles), 약 1분, -only로 단계 선택
```

산출물:

- `climats.json` — 클리마 851개(INAO 843 + 샤블리 1er 추정 8): 등급·마을·지역·별칭·면적·고도·경사·향·중심점·bbox
- `climats.pmtiles` — 벡터 z5–14, 레이어 `aoc`(면, `id` `g`=등급 0–3 `s`=정렬키), `outline`(공유 변 제거한 경계), `label`(점, `n` 이름)
- `terrain.pmtiles` — Terrarium PNG 512px, z5–11 전역 + z12–13 마을급 이상 주변
- `lieuxdits.json`/`.pmtiles` — 마을급 이상 구역에 20% 이상 걸친 지적도 lieu-dit 3,075개: 주 소속(`main`, 10 m 격자 겹침 비율 `overlaps`), 같은 이름 INAO 클리마(`climat`), 지형 통계, 지질 상위 3. 레이어 `ld`·`ld_line`·`ld_label`(`g` 등급, `c` 클리마 일치), z11–14
- `geology.json`/`.pmtiles` — BD Charm-50 범례(`legend`: 원문·암상 `lith`·한국어 `ko`·색), 클리마별 지질 상위 3(`climats`). 레이어 `geol`(`n` 범례, `k` 암상, `c` 색), z10–14. 1:5만 지표 지질이라 붕적층이 기반암을 덮은 곳은 붕적층으로 나온다
- `hydro.pmtiles` — `river`(`n` 이름, `i` 중요도 1–6), `water`(수면 0.1 ha 이상), z6–14
- `bordeaux.json`/`.pmtiles` — 지롱드 명칭 42개(`tier` 0 광역·1 지구·2 코뮌, 광역 Bordeaux는 타일 크기 때문에 그리지 않음), 등급 샤토 191곳(`aoc` 소속, 범위 밖 좌표는 `rejected:`로 버림). 레이어 `bx`·`bx_line`·`bx_label`, z5–14

INAO 데이터는 참고용이다(공식 경계는 INAO 도면). 화면에 출처와 갱신일을 표기한다.

## 직접 편집 콘텐츠 (`content/`, 저장소에 포함)

사실만 옮기고 항목마다 출처 URL을 남긴다. 서버가 시작할 때 읽고(`-content`), 존재하지 않는 클리마 id를 가리키면 시작하지 않는다.

- `producers.json` — 생산자와 뀌베. 모든 산지가 같은 형식을 쓴다. 현재 생산자 201곳(부르고뉴 109·보르도 86·론 6), 뀌베 1769개(2026-10-18).
  - 생산자: `id`, `region`(burgundy | bordeaux | rhone), `kind`(domaine | chateau | maison | winery), `name`, `ko`(선택), `village`(셀러 코뮌), `estate`(생산자 자체가 장소일 때, 예: `chateau:ch-chateau-lafite-rothschild`), `site`, `sources`, `accessed`, 셀러 좌표, `wines`
  - 뀌베: `id`(전체에서 유일), `name`, `ko`, `role`(grand_vin | second | third, 보르도 샤토용), `colour`(rouge | blanc | rose), `style`(sweet | sparkling), `grapes`(생산자가 공개한 식재 품종), `appellation`(라벨의 AOC·클리마), `vineyards`(포도가 나오는 밭, 2곳 이상이면 블렌드), `monopole`, `source_url`, `note`
  - 장소는 `종류:id` 참조로 적는다: `climat:`(INAO 클리마·AOC), `lieudit:`(지적도 리외디), `bx:`(보르도 AOC), `chateau:`(보르도 등급 샤토), `rh:`(론 AOC·세부 명칭·지적도 리외디). 서버가 시작할 때 모든 참조와 산지 일치를 검사하고, 틀리면 시작하지 않는다. 새 산지는 `internal/server/wines.go`의 `placeRegion`·`resolvePlace`에 장소 종류를 더한다.
  - 서버가 이 참조로 생산자 → 뀌베 → 장소, 장소 → 뀌베 → 생산자를 잇는다: `/api/producer/{id}`, `/api/wine/{id}`(같은 생산자의 다른 뀌베, 같은 밭의 다른 생산자 뀌베), `/api/wines?place=종류:id`. 검색은 생산자 이름, 생산자+뀌베("roumier amoureuses"), 장소 이름과 다른 뀌베 이름("Cuvée de l'Abeille")을 찾는다.
  - `source_type`은 `official` 또는 `secondary`이며 와인 값이 없으면 생산자 값을 따른다. 기존 데이터의 생략값은 공식 출처다. 미쉐린 선정 생산자 177곳의 대조 결과와 미연결 사유는 `docs/michelin-coverage-2026-10-18.json`. 2차 자료(수입사 카탈로그·전문 매체·명단 정리 사이트)를 추가했으며, 와인 `note`에 과거 인터뷰 등 한계를 기록한다. 선정 명단 등록을 전체 와인·소유 필지 수집 완료로 해석하지 않는다.
  - 기존 출처는 생산자 공식 사이트·산지 공식 기관·인증기관 Demeter 자료(2026-10-17~18 열람). 빈티지별 블렌딩 비율은 상시 품종 정보로 일반화하지 않는다. 최초 수집 때 de Vogüé·Coche-Dury·William Fèvre는 공식 사이트를 열 수 없어 Liger-Belair·Clos de Tart·Ponsot로 대체했다. 이후 de Vogüé·Coche-Dury는 2차 자료로 추가했다. Drouhin은 maison으로 분류하며, 개별 와인의 자가 소유 밭 여부를 일괄 추정하지 않는다. Liger-Belair는 후속 조회에서 원문에 광고성 문구 혼입이 발견되어 재검증을 보류했다.
- `owners.json` — 그랑 크뤼와 주요 1er 등 62곳의 모노폴 여부·소유자 수. 도멘 공식 출처는 일부이고 나머지는 위키백과·전문지 등 2차 자료(`sources[].type`). 출처마다 수치가 다르면 `owners_note`·`doubt`에 함께 적었다.
- `chablis-premier-cru.json` — AOC Chablis 규정(cahier des charges)의 1er 대표 클리마 17개, 소속 클리마, 클리마별 지적도 lieu-dit. INAO 파일에 없는 대표 클리마 8개는 파이프라인이 해당 lieu-dit을 INAO 샤블리 1er 구역으로 5 m 격자 잘라 그린다(`approx: true`, 경계 추정). Côte de Vaubarousse는 지적도 lieu-dit이 1er 구역과 거의 겹치지 않아 그리지 않는다.
- `villages.json`(마을 26곳), `tour.json`(그랑 크뤼 38곳: 코트 드 뉘 24·몽라셰군 5·샤블리 7·코르통군 2), `history.json`(사건 8개), `etymology.json`(클리마 이름 유래 35곳) — 한국어 글 `text_ko`와 출처 `sources[]`. 출처는 BIVB(vins-bourgogne.fr)·climats-bourgogne.com(`official`)과 위키백과 등(`secondary`). 화면은 출처 종류에 따라 "공식 자료"·"2차 자료" 배지를 붙인다. 글이 없거나 출처가 없는 항목은 서버가 거부한다.
- `producers.json`의 `address`·`lonlat` — 도멘 공식 사이트(없으면 SIRENE 등록 주소)의 셀러 주소를 BAN(adresse.data.gouv.fr, Licence Ouverte)으로 좌표 변환. `coord_src`가 `ban-street`면 번지가 없어 거리 단위 위치다. Google Maps·OSM은 쓰지 않았다.
- 2026-10-18 수집 범위·보류 항목은 `docs/content-collection-2026-10-18.json`과 `docs/content-review-2026-10-18.json`에 기록했다. 신규 생산자는 셀러 좌표를 추측하지 않고 비워 두었으며, 보르도는 기존 샤토 위치에 연결한다. 모든 생산자의 전체 카탈로그를 확보한 것은 아니다.
- 만든 방법: 조사 결과를 `.data/scripts/make_content.py`·`make_chablis1er.py`로 한 번 변환했다. 이후에는 이 파일을 직접 고친다.

## 지도 이미지 내보내기 (로컬 구현)

지도 오른쪽 단면도 버튼 위의 이미지 내보내기 버튼에서 현재 지도를 PNG로 저장한다. 제목 없이 자유 비율·현재 화면·16:9·1:1·9:16을 고르고, 영역을 이동하거나 네 모서리를 드래그해 자른다. 터치와 키보드 방향키(Shift: 큰 이동)를 지원한다. 미리보기와 출력 크기를 표시하며, 원래 지도·선택·설정을 변경하지 않는다.

- 현재 WebGL 화면 해상도의 지도만 복사한다. 메뉴·상세 패널·DOM 컨트롤은 포함하지 않는다. 고해상도 재렌더링·비교표 내보내기·설명 붙이기는 미구현이다.
- 출처와 참고용/추정 경계 안내는 출력 비율을 바꾸지 않고 이미지 내부 하단에 다시 그린다. 출처가 이미지 절반 이상을 차지할 만큼 작은 영역은 저장하지 않는다.
- 타일 로딩과 지도 이동 종료를 기다린다(최대 20초). MapLibre 오류가 발생한 세션은 불완전한 지도 저장을 막고 새로고침을 안내한다. 촬영 모드·장면 저장/공유 확장은 별도 후속 작업이다.
- 재현: `CHROME=<chrome-headless-shell> node web/scripts/export.mjs http://127.0.0.1:8090`. 결과 PNG와 화면은 `.tmp/shots/export/`.
- 재사용 조건 원문 확인(2026-10-19): [IGN 공개 데이터](https://www.ign.fr/institut/des-donnees-et-logiciels-ouverts-au-service-de-la-nation), [BD ORTHO 메타데이터](https://www.data.gouv.fr/datasets/bd-ortho-r), [BRGM 데이터 조건](https://infoterre.brgm.fr/page/conditions-dutilisation-donnees), [USGS National Map](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map), [OSM 출처 표기](https://www.openstreetmap.org/copyright). 원본 지도 소스의 출처를 유지하며 OSM이 포함되면 인쇄물에서도 읽을 수 있는 저작권 URL을 추가한다. 원본 자료별 갱신일 표기 보강은 별도 확인이 필요하며, 내보낸 이미지의 모든 외부 사용에 대한 포괄적인 권리 보증은 아니다.

## 장면 저장·공유 (로컬 구현)

지도 오른쪽 이미지 버튼 위의 공유 버튼으로 현재 장면의 링크를 복사하거나, 이름을 붙여 이 브라우저에 저장한다. 저장한 장면은 기존 보관함의 **장면** 탭에서 다시 열거나 삭제한다. 다시 열기는 검증된 장면 URL로 이동하는 방식이다.

- 기존 `kind`/`id`/`view`/`lang`/`terrain` 공유 형식을 재사용하고 `scene` 파라미터(v1)에 산지 탐색 상태·배경·레이어·분석 설정을 추가한다. 기존 장소 링크는 그대로 동작한다. 장면 링크는 선택 대상 없이도 사용할 수 있다.
- 저장 이름은 URL에 넣지 않는다. 수신자의 기본 배경·언어를 덮어쓰지 않고, 사용자가 직접 배경이나 언어를 바꿀 때만 기본 설정을 저장한다.
- 로컬 키 `winegis.scenes.v1`에 이름과 검증된 장면 쿼리를 저장한다. 기존 즐겨찾기·최근 기록은 유지한다. 저장/삭제 실패 시 성공으로 표시하지 않으며, 클립보드 거부 시 직접 복사할 링크를 제공한다.
- 기존 공유를 지원하지 않는 선택 객체는 UI에서 안내하고 지도 화면만 저장한다. 다중 비교·단면도 선·열린 패널 배치·데이터 버전 스냅샷·계정 동기화는 저장 대상이 아니다. 화면 비율이 다르면 보이는 영역도 달라질 수 있다.
- 재현: `CHROME=<chrome-headless-shell> node web/scripts/scenes.mjs http://127.0.0.1:8090`. 단위 검사는 `scenes.test.ts`, 기존 링크 회귀는 `web/scripts/library.mjs`.

## 서버·웹

SEO: `web/seo.ts`가 빌드 때 홈·소개·가이드·개인정보·문의의 초기 HTML 메타 정보와 `sitemap.xml`을 만든다. 안내 페이지 제목·설명은 `web/src/pages/meta.ts`를 화면과 공유한다. Go 서버가 해당 경로에 각 HTML을 제공하고 없는 경로는 404로 응답한다. 페이지 추가 시 `pages/routes.ts`·메타·서버 경로·SEO 검사를 함께 수정한다. 본문은 여전히 React 클라이언트 렌더링이며, 지도 개별 밭·샤토의 검색용 상세 페이지나 서버 렌더링은 포함하지 않는다.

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

배경 지도: IGN Géoplateforme WMTS `ORTHOIMAGERY.ORTHOPHOTOS`(위성), TMS `PLAN.IGN` 벡터 스타일(지도). 키 불필요, WMTS·TMS는 IP당 요청 제한 대상에서 제외(Géoplateforme 「Limites d’usage des API」, 2026-10 확인), CORS 허용. 출처 표기 필요.

IGN 타일 중계·캐시 (`internal/ign`, `/ign/...`): 브라우저는 IGN에 직접 가지 않고 우리 서버를 거친다.
- 경로: `/ign/wmts/{ORTHOIMAGERY.ORTHOPHOTOS|GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2}/{z}/{x}/{y}.{jpg|png}`, `/ign/tms/PLAN.IGN/{z}/{x}/{y}.pbf`(건물 높이 포함), `/ign/styles/PLAN.IGN/{standard.json|sprite/PlanIgn[@2x].{json|png}}`. 이 밖의 레이어·줌(z>19)·지역(지롱드·부르고뉴·론 허용 범위 밖)은 404로, IGN 범용 미러로 쓰이지 않게 한다.
- 디스크 캐시 `-ign-cache`(기본 `.data/cache/ign`), 30일 뒤 다시 받기. IGN이 실패하면 오래된 사본을 내준다(`X-Cache: hit|miss|stale|error`).
- 일시 오류(400·404·408·429·5xx)는 0.3·1·3초 뒤 재시도(404는 1회, 최종 404는 10분 기억). 같은 타일 동시 요청은 IGN에 한 번만, IGN 동시 요청은 12개까지.
- 이용 조건(2026-10-17 확인): 데이터는 Licence Ouverte 2.0(출처 표기 유지), Géoplateforme CGU는 서비스에 지장을 주지 않을 것을 요구한다. 캐시·재배포를 막는 조항은 없다. 공개 배포 시 캐시 디스크 용량을 모니터링할 것.
- 측정(로컬): 캐시 적중 타일 응답 <1 ms, 첫 화면 idle 0.41–0.67 s(캐시 전 3.2 s, 이전 IGN 직결 0.8–6.1 s).

## 배포 (AWS 서울, `deploy/`)

개발 환경 없이 운영 하나만 둔다. 확인은 로컬(서버 + 브라우저 스크립트)에서 하고 main에 올리면 운영에 나간다.

```
사용자 ─ CloudFront(HTTPS, 원본 Cache-Control 따름) ─ EC2 t4g.small :8090 (CloudFront 대역만 허용, SSH 없음·SSM)
                                                      /srv/winemap/{releases,data,cache/ign}
S3 artifacts: releases/<sha>.tar.gz (코드·웹·content), data/<버전>/ (파이프라인 결과 2.3GB)
```

- 인프라: `deploy/terraform` (AWS 프로필 `sonju0427`, state는 로컬). `github_repo`를 정하면 GitHub OIDC 배포 역할이 생긴다. 도메인 `winegis.com`(Route 53 등록, 호스팅 영역은 등록 시 생성된 것을 읽기만 함): ACM 인증서(us-east-1, DNS 검증), apex·www의 A/AAAA 별칭, www는 CloudFront Function으로 apex에 301.
- 코드 배포: `deploy/release.sh`(커밋된 HEAD를 빌드해 S3에 올리고 SSM으로 `winemap-deploy <sha>`, 커밋 전에는 `ALLOW_UNCOMMITTED=1`로 묶음 내용 해시를 릴리스 이름으로 씀). 서버는 링크를 바꾸고 `/api/climats` 헬스 체크가 실패하면 직전 릴리스로 되돌린다. main push 때 `.github/workflows/deploy.yml`이 같은 스크립트를 실행한다(저장소 변수 `WINEMAP_BUCKET`·`WINEMAP_INSTANCE`·`WINEMAP_DISTRIBUTION`·`AWS_DEPLOY_ROLE`).
- 방문 통계: Google Analytics 4. `web/.env.production`에 `VITE_GA_ID=G-...`(측정 ID, 공개값)를 넣고 빌드하면 켜진다. 운영 호스트(`winegis.com`)의 프로덕션 빌드에서만 동작하고, 로컬·브라우저 스크립트에서는 아무것도 보내지 않는다(`web/src/analytics.ts`). 이벤트: `search`, `select_climat`, `select_feature`, `region_change`, `layer_toggle`, `analysis_layer`, `terrain_3d`, `profile_draw`, `story_open`, `guide_close`, `contact_sent`, `exception`(화면 오류, 페이지당 최대 10건).
- 데이터 배포: 파이프라인을 돌린 뒤 `AWS_PROFILE=sonju0427 deploy/upload-data.sh [버전]`. 현재와 직전 데이터만 서버에 남긴다. 첫 배포는 데이터 -> 코드 순서다(데이터가 없으면 서버가 뜨지 않는다).
- 두 스크립트 모두 `WINEMAP_BUCKET`, `WINEMAP_INSTANCE`, `WINEMAP_DISTRIBUTION`(terraform output)이 필요하고, 배포가 끝나면 CloudFront 캐시 전체(`/*`)를 무효화한다.
- OS 보안 업데이트는 dnf-automatic, 서버 장애는 EC2 자동 복구.
- 문의: `/contact` 폼 -> `POST /api/contact`(JSON, 내용 2,000자, 같은 IP 시간당 5건·하루 전체 200건, 숨은 필드로 봇 차단, IP는 저장하지 않음) -> 서버 `/srv/winemap/contact`에 파일로 쓰고 1분마다 S3 `contact/`로 옮김(1년 뒤 자동 삭제). 읽기: `AWS_PROFILE=sonju0427 WINEMAP_BUCKET=... deploy/contacts.sh`(새 문의만 출력, `.data/contact-inbox`에 보관). 로컬 서버는 `-contact-dir`(기본 `.data/contact`).

## 론 (2026-10-18)

- 범위: Inter Rhône 공식 목록의 와인 AOC 전체. 54개 **AOC·세부 명칭 항목**(AOC 54개라는 뜻은 아님): 코트 뒤 론 1, 빌라주 1, 지명 빌라주 21, 크뤼 18, 기타 론 계곡 AOC 11, 천연 감미 와인 2. 증류주(fine·marc)와 IGP는 이번 AOC 지도 범위에 포함하지 않는다.
- 원천 목록·개별 공식 URL·확인일: `internal/aoc/rhone_catalog.json`. INAO 2026-10-12 공개본의 `id_denom`으로 연결한다. 부서 이름으로 고르지 않아 보졸레 등 인접 산지가 섞이지 않는다. Laudun은 크뤼이며 Rasteau 일반 와인·천연 감미 와인은 별도 항목이다.
- 재현 명령(기존 부르고뉴·보르도 원본도 유지):
  ```sh
  python3 scripts/fetch_rhone_sources.py cadastre
  python3 scripts/fetch_rhone_sources.py geology
  python3 scripts/fetch_rhone_sources.py hydro
  python3 scripts/fetch_rhone_sources.py dem  # 7zz 필요, 수 GB 다운로드·압축 해제
  go run ./cmd/pipeline dem
  go run ./cmd/pipeline extras -only geology,hydro,rhone,rhone-lieuxdits,terrain
  ```
  `dem` 변환은 도 경계의 NoData를 병합하므로 **기존 D021·D071·D089 ASC도 같은 입력 디렉터리에 유지**한다. `terrain`은 두 산지 인덱스의 범위를 합쳐 `terrain.pmtiles`를 다시 만든다. 부르고뉴 `build`를 다시 실행했다면 위 `extras ... terrain`을 마지막에 실행한다. 기대한 INAO 명칭·경계나 고도 표본이 사라지면 빌드를 실패시킨다.
- 52개 항목은 INAO 필지 경계로 표시한다. **Visan·Duché d’Uzès는 이 공개본에 필지 경계가 없어** 검색·목록·상세 정보만 제공한다. 임의 중심점·0 면적·추정 도형을 만들지 않는다. 법적 경계나 실제 식재·소유 면적을 뜻하지 않는다.
- API: `/api/rhone`(AOC 목록·리외디), `/api/rhone/{id}`(지질 상세), `/tiles/rhone/{z}/{x}/{y}.mvt`, `/tiles/rhone-lieuxdits/{z}/{x}/{y}.mvt`. 장소 참조 `rh:<id>`는 기존 생산자·뀌베 연결 형식을 그대로 사용한다. 공식 출처가 확인된 생산자 6곳·뀌베 40종을 등록했다. 전체 생산자·와인 목록은 아니며, 셀러 위치는 공식 주소와 BAN 번지 일치가 확인된 3곳만 표시한다.
- UI: 기존 산지 전환·검색·상세 패널에 통합. AOC 목록에서 경계 없는 항목도 선택할 수 있다. 분류별 색상은 부르고뉴 등급과 별개이며 ‘기타 AOC’는 하위 등급이 아니다.
- 지형: IGN RGE ALTI 5 m(D007·026·030·042·069·084), 고도·평균 경사·향, 3D, 경사/향 레이어, 직접 그리는 단면도를 제공한다. 단면의 론 AOC 분류는 부르고뉴 등급과 별개다. 기존 보르도 평면 기울임과 부르고뉴 3D는 유지한다.
- 지질: [BRGM BD Charm-50](https://infoterre.brgm.fr/page/cartes-geologiques-departementales-150-000-bd-charm-50), 위 6개 도의 1:5만 지표 지질과 AOC별 면적 비율. 하천·수면: [IGN BD TOPO WFS](https://data.geopf.fr/wfs/ows), bbox 3.8,43.3–6.1,45.7. 리외디 12,160곳: [Etalab 지적도](https://cadastre.data.gouv.fr/datasets/cadastre-etalab), 같은 도의 지명 구역 중 AOC와 20% 이상 겹치는 곳(10 m 격자 추정). 리외디는 별도 등급·실제 식재·소유 경계가 아니다. 지도와 같은 분류 우선순위(광역보다 세부 분류 우선)를 적용한 뒤 가장 많이 겹치는 AOC를 연결하며, 생산자 와인과의 지적도 연결은 공식 근거 없이 추정하지 않는다.
- IGN 5 m 원본 배포일: D007·026·030·084는 2022-12-16, D042·069는 2023-08-10. 이는 배포일이며 모든 지점의 측량일이 같다는 뜻은 아니다. 다운로드 스크립트는 공식 Atom 카탈로그에서 현재 파일명을 확인한다. 기초 고도는 [IGN RGE ALTI](https://geoservices.ign.fr/rgealti), Licence Ouverte.
- 브라우저 검사: `CHROME=... node web/scripts/rhone.mjs http://127.0.0.1:8090 .tmp/shots`. 데스크톱·모바일, 54개 목록, 선택 강조, 경계 누락 안내, 검색과 산지 전환·실제 3D 고도를 확인한다. `rhone-enriched.mjs`는 리외디·지질·하천·뀌베/생산자 이동·그린 단면의 AOC 선택을 검사한다.
- 운영 배포는 별도 승인 후 **데이터 → 코드** 순서로 실행한다. 이번 작업은 로컬 구현·검증만 수행했다.

- 산지 선택은 세 산지 공통 AOC 드롭다운을 사용한다. 부르고뉴는 세부 지역별 마을·그랑 크뤼 AOC 및 지역 명칭, 보르도는 권역별 AOC, 론은 분류별 항목을 표시한다. 개별 1er 크뤼 밭·샤토는 검색과 지도에서 선택한다. 공통 선택·상세 이동·모바일 검사는 `CHROME=... node web/scripts/appellations.mjs http://127.0.0.1:8090`으로 실행한다.
- 영어 회귀 검사: `CHROME=... node web/scripts/rhone-language.mjs http://127.0.0.1:8090`. 세 산지 드롭다운의 원문 지명·영문 분류, 론 AOC/리외디/경계 미제공 안내, 상세 화면에서 언어 전환과 새로고침 후 언어 유지, 모바일 넘침을 확인한다. 한글 독음은 기존 정책대로 상세 화면에 병기한다.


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

`uv run scripts/build_champagne.py`로 Cadastre Etalab(2026-09-01)과 IGN BD TOPO Vigne를 결합한 클릭 가능 지적 필지를 생성한다. `.data/build/champagne/index.json`이 있으면 샴파뉴 지역 선택이 활성화된다. 코뮌별 지연 로딩을 사용하며, `/api/champagne`와 `/api/champagne/{insee}`를 제공한다. 산출물은 기존과 같이 코드와 별도 배포 대상이다.

이는 **공식 AOC 경계가 아니다.** 실제 지적 경계와 IGN 포도 재배 구역이 50% 이상 겹치는 탐색 후보이며, AOC·생산자 소유·크뤼 등급을 추정하지 않는다. 데이터 수집 범위·누락·라이선스·INAO 도면 조사 및 AOC 연결 제한은 [샴파뉴 데이터 기록](docs/champagne-data.md)을 따른다. 브라우저 검증: `CHROME=… node web/scripts/champagne.mjs [baseURL]`.

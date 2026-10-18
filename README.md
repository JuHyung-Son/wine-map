# wine-map

부르고뉴·보르도·론 와인 산지 및 샴파뉴 지적 필지 지도. Go 데이터 파이프라인·서버 + MapLibre 웹.

## 언어 지원

- 한국어·영어: 언어 버튼, URL `?lang=ko|en`, 저장한 선택, 브라우저 언어 순으로 결정한다(명시 선택이 최우선). 그 외 브라우저 언어는 영어로 시작한다. 전환 시 지도와 선택 항목을 다시 만들지 않는다.
- `web/src/locale.ts`가 언어 상태와 표시 문자열 번역을 담당한다. `web/src/locales/en.json`은 한국어 원문을 키로 쓰며, `ko.json`은 기존 영어 주의사항을 한국어로 제공한다. API 원본·출처 URL·프랑스어 고유명사·지도 ID는 변경하지 않는다.
- 숫자·이름을 포함한 서버 설명은 `{0}`, `{1}` 자리표시자 메시지로 번역한다. 원문 설명을 변경하면 해당 번역과 회귀 테스트도 함께 수정한다. 새 언어는 카탈로그를 추가하고 `LANGUAGES` 및 타입 검사되는 `catalogs`에 등록한다.
- UI뿐 아니라 마을·역사·어원·투어·와인 주의사항의 번역을 유지한다. 외부 수집 양식은 동일하며 새 콘텐츠의 검수 과정에 번역을 포함한다. 누락된 원문을 감추지 않으며 번역 누락 검사를 통과하기 전에는 영어 지원 완료로 취급하지 않는다.
- `npm test`는 콘텐츠 번역 누락과 언어 선택·설명 치환을 검사한다. `CHROME=… node web/scripts/language-core.mjs`는 실제 브라우저의 언어 전환·선택 유지·페이지·모바일을 검사한다. 기존 브라우저 스크립트의 기본 언어는 한국어다.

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

- `producers.json` — 생산자와 뀌베. 모든 산지가 같은 형식을 쓴다. 현재 생산자 55곳(부르고뉴 30·보르도 25), 뀌베 299개(2026-10-18).
  - 생산자: `id`, `region`(burgundy | bordeaux | rhone), `kind`(domaine | chateau | maison | winery), `name`, `ko`(선택), `village`(셀러 코뮌), `estate`(생산자 자체가 장소일 때, 예: `chateau:ch-chateau-lafite-rothschild`), `site`, `sources`, `accessed`, 셀러 좌표, `wines`
  - 뀌베: `id`(전체에서 유일), `name`, `ko`, `role`(grand_vin | second | third, 보르도 샤토용), `colour`(rouge | blanc | rose), `style`(sweet | sparkling), `grapes`(생산자가 공개한 식재 품종), `appellation`(라벨의 AOC·클리마), `vineyards`(포도가 나오는 밭, 2곳 이상이면 블렌드), `monopole`, `source_url`, `note`
  - 장소는 `종류:id` 참조로 적는다: `climat:`(INAO 클리마·AOC), `lieudit:`(지적도 리외디), `bx:`(보르도 AOC), `chateau:`(보르도 등급 샤토), `rh:`(론 AOC·세부 명칭·지적도 리외디). 서버가 시작할 때 모든 참조와 산지 일치를 검사하고, 틀리면 시작하지 않는다. 새 산지는 `internal/server/wines.go`의 `placeRegion`·`resolvePlace`에 장소 종류를 더한다.
  - 서버가 이 참조로 생산자 → 뀌베 → 장소, 장소 → 뀌베 → 생산자를 잇는다: `/api/producer/{id}`, `/api/wine/{id}`(같은 생산자의 다른 뀌베, 같은 밭의 다른 생산자 뀌베), `/api/wines?place=종류:id`. 검색은 생산자 이름, 생산자+뀌베("roumier amoureuses"), 장소 이름과 다른 뀌베 이름("Cuvée de l'Abeille")을 찾는다.
  - 출처는 생산자 공식 사이트·산지 공식 기관·인증기관 Demeter 자료(2026-10-17~18 열람). 빈티지별 블렌딩 비율은 상시 품종 정보로 일반화하지 않는다. 계획한 de Vogüé·Coche-Dury·William Fèvre는 공식 사이트를 열 수 없어 Liger-Belair·Clos de Tart·Ponsot로 대체했다. Drouhin은 maison으로 분류하며, 개별 와인의 자가 소유 밭 여부를 일괄 추정하지 않는다. Liger-Belair는 후속 조회에서 원문에 광고성 문구 혼입이 발견되어 재검증을 보류했다.
- `owners.json` — 그랑 크뤼와 주요 1er 등 62곳의 모노폴 여부·소유자 수. 도멘 공식 출처는 일부이고 나머지는 위키백과·전문지 등 2차 자료(`sources[].type`). 출처마다 수치가 다르면 `owners_note`·`doubt`에 함께 적었다.
- `chablis-premier-cru.json` — AOC Chablis 규정(cahier des charges)의 1er 대표 클리마 17개, 소속 클리마, 클리마별 지적도 lieu-dit. INAO 파일에 없는 대표 클리마 8개는 파이프라인이 해당 lieu-dit을 INAO 샤블리 1er 구역으로 5 m 격자 잘라 그린다(`approx: true`, 경계 추정). Côte de Vaubarousse는 지적도 lieu-dit이 1er 구역과 거의 겹치지 않아 그리지 않는다.
- `villages.json`(마을 26곳), `tour.json`(그랑 크뤼 38곳: 코트 드 뉘 24·몽라셰군 5·샤블리 7·코르통군 2), `history.json`(사건 8개), `etymology.json`(클리마 이름 유래 35곳) — 한국어 글 `text_ko`와 출처 `sources[]`. 출처는 BIVB(vins-bourgogne.fr)·climats-bourgogne.com(`official`)과 위키백과 등(`secondary`). 화면은 출처 종류에 따라 "공식 자료"·"2차 자료" 배지를 붙인다. 글이 없거나 출처가 없는 항목은 서버가 거부한다.
- `producers.json`의 `address`·`lonlat` — 도멘 공식 사이트(없으면 SIRENE 등록 주소)의 셀러 주소를 BAN(adresse.data.gouv.fr, Licence Ouverte)으로 좌표 변환. `coord_src`가 `ban-street`면 번지가 없어 거리 단위 위치다. Google Maps·OSM은 쓰지 않았다.
- 2026-10-18 수집 범위·보류 항목은 `docs/content-collection-2026-10-18.json`과 `docs/content-review-2026-10-18.json`에 기록했다. 신규 생산자는 셀러 좌표를 추측하지 않고 비워 두었으며, 보르도는 기존 샤토 위치에 연결한다. 모든 생산자의 전체 카탈로그를 확보한 것은 아니다.
- 만든 방법: 조사 결과를 `.data/scripts/make_content.py`·`make_chablis1er.py`로 한 번 변환했다. 이후에는 이 파일을 직접 고친다.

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

## 샴파뉴 지적 필지 탐색

`uv run scripts/build_champagne.py`로 Cadastre Etalab(2026-09-01)과 IGN BD TOPO Vigne를 결합한 클릭 가능 지적 필지를 생성한다. `.data/build/champagne/index.json`이 있으면 샴파뉴 지역 선택이 활성화된다. 코뮌별 지연 로딩을 사용하며, `/api/champagne`와 `/api/champagne/{insee}`를 제공한다. 산출물은 기존과 같이 코드와 별도 배포 대상이다.

이는 **공식 AOC 경계가 아니다.** 실제 지적 경계와 IGN 포도 재배 구역이 50% 이상 겹치는 탐색 후보이며, AOC·생산자 소유·크뤼 등급을 추정하지 않는다. 데이터 수집 범위·누락·라이선스·INAO 도면 조사 및 AOC 연결 제한은 [샴파뉴 데이터 기록](docs/champagne-data.md)을 따른다. 브라우저 검증: `CHROME=… node web/scripts/champagne.mjs [baseURL]`.

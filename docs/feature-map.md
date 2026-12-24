# WineGIS 기능 지도

사용자가 보는 기능과 그 기능에 도달하는 방법이다. 기계가 읽는 원본은 [feature-map.json](feature-map.json)이고, 이 문서는 같은 내용을 사람이 따라갈 수 있게 적는다. 산지·안내 경로·기능 id가 빠지면 `npm --prefix web run check:features`가 실패한다.

## 실행

정적 검사(브라우저 없음, CI에서도 실행):

```sh
npm --prefix web run check:features
```

운영 또는 지정한 서버를 기능 지도대로 확인한다. 기본 대상은 `https://winegis.com`이다. 스크린샷과 요약은 `artifacts/verify/`에 남고 Git에는 들어가지 않는다.

```sh
npm --prefix web run verify
npm --prefix web run verify -- --base http://127.0.0.1:8090
npm --prefix web run verify -- --base https://winegis.com --video
npm --prefix web run verify -- --only map,region:burgundy,search
```

로컬 대상은 `web/dist`를 서빙하는 Go 서버(`http://127.0.0.1:8090`)다. Vite 개발 서버는 안내 페이지 HTML을 만들지 않는다. Chrome은 `CHROME`에 바이너리 경로를 주거나, 없으면 `/usr/bin/google-chrome`을 쓰고, 그것도 없으면 Playwright가 설치한 Chromium을 쓴다. 마지막 경우는 `npx --prefix web playwright install chromium`이 필요하다.

`--video`는 데스크톱 흐름을 `artifacts/verify/walkthrough.webm`으로 남긴다. 문의 전송과 공유 링크 생성은 하지 않는다.

끝난 뒤 표준 출력에 `PASS`/`FAIL` 줄과 `N passed, M failed`가 나온다. 실패가 있으면 종료 코드는 1이고, 각 실패의 스크린샷은 `artifacts/verify/`에 있다. `summary.json`에 같은 결과가 들어 있다.

## 지도가 정상이라는 뜻

지도 화면은 `?debug`로 연다. 그러면 `window.__map`이 생긴다. 검증기는 첫 방문 안내를 이미 본 것으로 두고(`winegis.guide.v1=done`) 지도 자체를 본다.

- 캔버스가 보이고 WebGL 대체 화면(`.map-webgl-fallback`)과 데이터 오류 알림(`.canopy-error`)이 없다.
- 스타일이 로드된다. 타일 한 장의 취소·누락은 기록만 하고, 스타일·소스 오류와 페이지 예외, 같은 출처의 5xx는 실패다. 분석·광고 스크립트(Google, OpenAI 픽셀)의 콘솔 오류는 앱 실패로 세지 않는다.
- 산지 URL의 카메라 중심은 그 산지의 `box` 안에 있고, 선택된 산지 칩의 영어 이름이 지도와 같다.

## 기능

| id | 도달 | 주요 선택자 | 정상 |
|---|---|---|---|
| `map` | `/?lang=en&debug` | `.map`, `.maplibregl-canvas`, `input[type='search']`, `.region-chips` | 캔버스와 스타일, 오류 알림 없음 |
| `region-chips` | `/?lang=en&region={id}&debug` | `.region-trigger` | 산지 버튼이 영어 산지명, 카메라가 산지 상자 안 |
| `search` | 같은 지도의 검색창. `/` 키로 포커스 | `input[type='search']`, `#search-results` | `romanee conti` 입력 후 Enter로 결과 선택 |
| `place-panel` | 검색 결과가 여는 상세 | `.place h2`, `.place-close` | 제목이 `Romanée-Conti`이고 닫힌다. 생산자·뀌베·산지 정보도 같은 `.place` |
| `story` | 부르고뉴, 선택 없음 | `[role=group][aria-label='Tours and history']`, `.tour-card`, `.history-card` | Grand Cru tour와 History가 각각 카드를 연다 |
| `layers` | Layers 버튼 | `.layer-tile`, `.layer-card` | 배경 지도 그룹이 열린다 |
| `lr-basin` | `/?lang=en&region=languedoc&debug` | `.legend`, `lr-basin-geography-outline` | 별도 분지 라벨 없이 줌 10 미만은 랑그도크·루시용 산지명, 10부터 AOC명. 범례에 Languedoc-Roussillon basin (renamed Sud de France) 행이 있고, 금색 실선은 줌 10 미만에서 숨기고 줌 10부터 2px |
| `terrain` | 부르고뉴 3D 버튼 | `.terrain-ctrl button` | 클릭 후 pitch가 10도를 넘고, 2D로 돌아오면 5도 미만 |
| `explorer` | Open explorer | `.drawer.open`, `.sidebar` | 클리마 트리가 보이고 Close explorer로 닫힌다 |
| `language` | `.language-toggle` (모바일 서랍은 `.language-switcher`) | Français / Italiano / Español / English / 日本語 / 한국어 | 日本語로 검색 라벨이 바뀌고 English로 돌아온다 |
| `guide-pages` | `/{fr\|it\|es\|en\|ja\|ko}/regions/{slug}`, 생산자는 `/{lang}/producers/{slug}` | `h1`, `.region-map-link`, `main#content` | 200, 제목·meta description·canonical·og:title·og:description·og:url, canonical은 `https://winegis.com` + 경로 |
| `info-pages` | `/business`도 6개 언어(`/fr/business`, `/ko/business`)로 있다. 영어는 `/guide`처럼 접두어 없음. 나머지 언어는 `/fr/guide`, `/ja/about`처럼 언어 접두어를 붙인다 | `h1`, 문의는 `form.contact-form` | 위와 같은 head. 폼은 제출하지 않는다 |
| `mobile` | 390×844, `/?lang=en&region=burgundy&debug` | `.region-explore`, `.drawer.open .drawer-regions` | 지역 탐색 버튼이 공통 드로어를 열고 지도 캔버스가 남는다 |
| `api-version` | `GET /api/version` | 없음 | 200, `Cache-Control: no-store`, JSON에 `commit`(비어 있지 않음), `built_at`, `data_version` |
| `share` | `/s/{id}` | 없음 | 앱이 `/s/`로 공유 지도를 연다. 검증은 이 분기가 `web/src/main.tsx`에 있는지만 본다. `POST /api/shares`는 호출하지 않는다 |

예시로 열어 보는 개별 가이드는 `/en/regions/montrachet`와 `/en/producers/louis-jadot`다. 나머지 가이드·정보 페이지는 경로 패턴으로 덮고, 정적 검사가 사이트맵의 모든 URL을 확인한다.

## 산지

지도 id와 영어 가이드 슬러그가 다른 곳이 있다. 지도는 `/?lang=en&region={id}&debug`, 영어 가이드는 `/en/regions/{guide_slug}`다.

| id | 영어 이름 | 가이드 |
|---|---|---|
| `burgundy` | Burgundy | `/en/regions/burgundy` |
| `bordeaux` | Bordeaux | `/en/regions/bordeaux` |
| `rhone` | Rhône | `/en/regions/rhone` |
| `champagne` | Champagne | `/en/regions/champagne` |
| `alsace` | Alsace | `/en/regions/alsace` |
| `beaujolais` | Beaujolais | `/en/regions/beaujolais` |
| `loire` | Loire Valley | `/en/regions/loire-valley` |
| `jura` | Jura | `/en/regions/jura` |
| `languedoc` | Languedoc | `/en/regions/languedoc` |
| `roussillon` | Roussillon | `/en/regions/roussillon` |
| `provence` | Provence | `/en/regions/provence` |
| `sud-ouest` | South West France | `/en/regions/southwest-france` |
| `savoie` | Savoie | `/en/regions/savoie` |
| `corse` | Corsica | `/en/regions/corsica` |
| `napa` | Napa Valley | `/en/regions/napa-valley` |
| `sonoma` | Sonoma | `/en/regions/sonoma` |
| `willamette` | Oregon · Willamette Valley | `/en/regions/willamette-valley` |
| `paso-robles` | Paso Robles | `/en/regions/paso-robles` |
| `santa-barbara` | Santa Barbara | `/en/regions/santa-barbara` |
| `walla-walla` | Walla Walla Valley | `/en/regions/walla-walla-valley` |
| `finger-lakes` | Finger Lakes | `/en/regions/finger-lakes` |
| `us-ava` | Other US AVAs | `/en/regions/us-ava-map` |
| `mosel` | Mosel | `/en/regions/mosel` |
| `pfalz` | Pfalz | `/en/regions/pfalz` |
| `rheinhessen` | Rheinhessen | `/en/regions/rheinhessen` |
| `nahe` | Nahe | `/en/regions/nahe` |
| `ahr` | Ahr | `/en/regions/ahr` |
| `rheingau` | Rheingau | `/en/regions/rheingau` |
| `franken` | Franken | `/en/regions/franken` |
| `baden` | Baden | `/en/regions/baden` |
| `priorat` | Priorat | `/en/regions/priorat` |
| `ribera` | Ribera del Duero | `/en/regions/ribera-del-duero` |
| `rioja` | Rioja | `/en/regions/rioja` |
| `galicia` | Galicia | `/en/regions/galicia` |
| `barolo` | Barolo | `/en/regions/barolo` |
| `barbaresco` | Barbaresco | `/en/regions/barbaresco` |
| `chianti-classico` | Chianti Classico | `/en/regions/chianti-classico` |
| `barossa` | Barossa | `/en/regions/barossa` |
| `adelaide-hills` | Adelaide Hills | `/en/regions/adelaide-hills` |
| `hunter` | Hunter | `/en/regions/hunter` |
| `mclaren-vale` | McLaren Vale | `/en/regions/mclaren-vale` |
| `margaret-river` | Margaret River | `/en/regions/margaret-river` |
| `yarra-valley` | Yarra Valley | `/en/regions/yarra-valley` |
| `tasmania` | Tasmania | `/en/regions/tasmania` |
| `great-southern` | Great Southern | `/en/regions/great-southern` |
| `etna` | Etna | `/en/regions/etna` |
| `montalcino` | Montalcino | `/en/regions/montalcino` |
| `bolgheri` | Bolgheri | `/en/regions/bolgheri` |
| `alto-adige` | Alto Adige | `/en/regions/alto-adige` |
| `valpolicella` | Valpolicella | `/en/regions/valpolicella` |
| `montepulciano` | Montepulciano | `/en/regions/montepulciano` |
| `soave` | Soave | `/en/regions/soave` |
| `conegliano-valdobbiadene` | Conegliano Valdobbiadene | `/en/regions/conegliano-valdobbiadene` |
| `franciacorta` | Franciacorta | `/en/regions/franciacorta` |
| `douro` | Douro | `/en/regions/douro` |
| `vinho-verde` | Vinho Verde | `/en/regions/vinho-verde` |
| `dao` | Dão | `/en/regions/dao` |
| `madeira` | Madeira | `/en/regions/madeira` |
| `portugal` | Other Portuguese regions | `/en/regions/portugal-wine-regions` |
| `wachau` | Wachau | `/en/regions/wachau` |
| `kamptal` | Kamptal | `/en/regions/kamptal` |
| `kremstal` | Kremstal | `/en/regions/kremstal` |
| `austria` | Other Austrian regions | `/en/regions/austria-wine-regions` |
| `maipo` | Maipo Valley | `/en/regions/maipo-valley` |
| `colchagua` | Colchagua Valley | `/en/regions/colchagua-valley` |
| `uco-valley` | Uco Valley | `/en/regions/uco-valley` |
| `mendoza` | Mendoza | `/en/regions/mendoza` |
| `chile-wine` | Other Chilean regions | `/en/regions/chile-wine-map` |
| `argentina-wine` | Other Argentine regions | `/en/regions/argentina-wine-map` |
| `marlborough` | Marlborough | `/en/regions/marlborough` |
| `central-otago` | Central Otago | `/en/regions/central-otago` |
| `hawkes-bay` | Hawke's Bay | `/en/regions/hawkes-bay` |
| `new-zealand` | Other New Zealand regions | `/en/regions/new-zealand` |
| `stellenbosch` | Stellenbosch | `/en/regions/stellenbosch` |
| `swartland` | Swartland | `/en/regions/swartland` |
| `walker-bay` | Walker Bay | `/en/regions/walker-bay` |
| `south-africa` | Other South African regions | `/en/regions/south-africa` |

## 안내·정보 페이지

영어가 x-default다. 각 경로의 `h1`은 JSON의 `h1`과 같고, 번역 카탈로그와 맞는지 정적 검사가 확인한다.

`/guide`, `/about`, `/privacy`, `/terms`, `/refund`, `/contact`, `/releases`

`/ko/guide`, `/ko/about`, `/ko/privacy`, `/ko/terms`, `/ko/refund`, `/ko/contact`, `/ko/releases`

`/ja/guide`, `/ja/about`, `/ja/privacy`, `/ja/terms`, `/ja/refund`, `/ja/contact`, `/ja/releases`

`/fr/guide`, `/fr/about`, `/fr/privacy`, `/fr/terms`, `/fr/refund`, `/fr/contact`, `/fr/releases`

`/it/guide`, `/it/about`, `/it/privacy`, `/it/terms`, `/it/refund`, `/it/contact`, `/it/releases`

`/es/guide`, `/es/about`, `/es/privacy`, `/es/terms`, `/es/refund`, `/es/contact`, `/es/releases`

홈 `/`는 지도다. canonical은 `https://winegis.com/`이다.

## 최신으로 유지하기

`web/src/featureMap.test.ts`가 다음을 실패로 본다.

- `REGIONS`의 산지가 JSON에 없거나, JSON의 id·영어 이름·카메라 상자가 코드와 다르다.
- 지역 가이드 슬러그가 지도의 `guide_slug`와 다르거나, 슬러그가 중복이다.
- 사이트맵 경로가 `covers`의 `/`, `/business`, `INFO_PATHS`, `SITEMAP_GUIDE_PATHS`로 설명되지 않는다.
- 정보 페이지 경로가 `pages`와 다르거나, 이 문서에 기능 id·산지 id·정보 경로가 빠졌다.
- `features[].check`가 검증 CLI가 아는 검사가 아니거나, `/api/version`·`/s/` 분기가 코드에서 사라졌다.

`web/src/regionSeo.test.ts`는 산지 설정의 필수 필드와 좌표, 가이드 카탈로그의 제목·설명을 보고, 홈·정보 페이지·가이드마다 title, meta description, canonical, `og:title`, `og:description`, `og:url`이 있으며 사이트맵에 들어 있는지 확인한다. `hold`가 붙은 가이드는 noindex이고 사이트맵에 없다. 그 표시는 품질 기준에 못 미친 페이지를 빼 두는 장치라, 검사도 그 규칙을 따른다.

산지나 경로를 추가하면 JSON과 이 문서의 표에 한 줄씩 더한다. 검사는 빠진 줄을 경로와 함께 알려 준다.

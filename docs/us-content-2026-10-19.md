# 미국 밭 콘텐츠 수집 — 2026-10-19

로컬 작업 기준. 운영 배포나 미국 전체 전수 수록을 뜻하지 않는다.

## 확보량

- 공식 명칭: 89 → 143곳(+54). 나파 48, 소노마 41, 윌래밋 54.
- 설명 31곳(KO/EN), 품종 67곳, 식재 연도 50곳. 같은 항목에 겹치는 값이므로 합산하지 않는다.
- 공식 명칭과 OSM 경계가 명시적으로 연결된 곳 7, 위치 미확인 136.
- 생산자 엔터티 4개와 와인 23종 추가: Kistler 12, Cristom 5, Roserock Drouhin Oregon 4, Stag’s Leap Wine Cellars 2.
- 이름 목록의 producer 문자열과 독립 생산자 엔터티 수는 다르다. 모든 생산자 와인 수록을 완료한 것이 아니다.

## 이번 추가 근거

- Far Niente Wine Estates: https://farniente.com/vineyards — 공개 페이지의 포트폴리오 34곳, AVA·품종·식재 연도. 관련 와이너리 표기를 그대로 사용하며 소유 관계를 추론하지 않는다.
- Cristom: https://cristomvineyards.com/vineyards/ — 에스테이트 5곳과 협력 밭 12곳. 반복 표시되는 Trisaetum은 한 번만 수록.
- Stag’s Leap: https://www.stagsleapwinecellars.com/estate/vineyards/ — S.L.V.와 FAY 2곳.
- Roserock: https://roserockoregon.com/our-vineyard/ — Roserock 1곳, 남부 Eola-Amity Hills 위치·토양·품종. 기존 OSM way 738358693과 이름/지역 대조. OSM은 공식 소유·측량 경계가 아니다.
- Kistler: https://kistlervineyards.com/press/ — 기존 10곳의 설명·품종과 12종 와인. Cuvée Cathleen은 Kistler Vineyard의 와인이며 별도 밭으로 추가하지 않음.
- Martinelli: https://www.martinelliwinery.com/vineyards/ — 기존 15곳의 품종·식재 연도.
- Bergström: https://bergstromwines.com/place/ — 기존 5곳의 식재 연도.
- Cristom 와인: https://cristomvineyards.com/wp-content/uploads/2024/03/Cristom-Vineyards-Single-Vineyard-Pinot-Noir-Sell-Sheet-3.20.24.pdf — 5종 단일 밭 Pinot Noir. 과거 문서의 출시 이력이며 현재 판매 재고를 보장하지 않음.
- Roserock 와인: https://roserockoregon.com/our-wine/ — 4종.
- Stag’s Leap 와인: https://www.stagsleapwinecellars.com/collection/slv-cabernet-sauvignon-collection/ 및 https://www.stagsleapwinecellars.com/collection/fay-cabernet-sauvignon-collection/ — 각 1종.

각 항목의 source_url/additional_sources 및 와인의 source_url로 개별 근거를 유지한다. 짧은 사실 요약만 작성했으며 원문 홍보 문구를 복제하지 않았다.

## 한계

이름·품종·연도·설명·경계의 확보 수준은 서로 다르다. 모든 항목이 충분히 설명된 상태는 아니다. 좌표 없는 밭은 검색·텍스트 상세만 제공하며 와이너리 주소를 밭 위치로 대체하지 않는다. AVA와 밭, 개별 블록 및 와인명도 구분한다. 공급·소유·품종 구성은 시기별로 달라질 수 있다.

## 검증 명령

- `go test ./internal/server -run 'TestUSContent|TestWine|TestNamedVineyard|TestUSVineyard'`
- `cd web && npm run build && npx vitest run`
- `CHROME=… node web/scripts/us-content.mjs http://127.0.0.1:18093`

## 후속 생산자 확대

사용자의 생산자 확대 요청에 따라 17곳·88종 추가. 미국 합계는 생산자 **21곳**(나파 10, 소노마 4, 윌래밋 7), 와인 **111종**이다. 111종 중 78종은 확인된 기존 밭 항목과 연결한다. 지역은 생산자 탐색 분류이며 모든 원료 산지를 의미하지 않는다. 예를 들어 나파의 Aubert와 소노마 CIX 연결은 밭의 소노마 소속을 그대로 유지한다.

추가 생산자: Aubert, Martinelli, Heitz Cellar, Walter Scott Wines, Bergström Wines, Beaux Frères, Elk Cove Vineyards, Penner-Ash Wine Cellars, Ridge Vineyards, Abreu Vineyards, Far Niente, Nickel & Nickel, Bella Union, Post & Beam, EnRoute, Opus One, Duckhorn Vineyards.

생산자별 추가 수와 확인한 공식 URL은 `docs/us-producers-2026-10-19.json`에 기록했다. 서로 다른 빈티지·용량은 중복 항목으로 늘리지 않는다. 품종 비율은 빈티지별로 다르므로 수록하지 않았고, 원료 밭을 확인하지 못한 와인은 이름에서 임의 연결하지 않았다. 과거 기술자료에 있는 와인은 출시 이력으로 포함되며 현재 생산·재고를 보장하지 않는다. 브랜드가 같은 그룹에 속하더라도 독립된 공식 생산자 브랜드로 구분했으며 21개의 독립 기업이라는 뜻은 아니다.

실제 검증: `web/scripts/us-producers.mjs`는 추가한 전 생산자의 API·와인 수·한글 검색·밭 역방향 연결, 나파 생산자와 소노마 밭의 소속 보존을 검사한다. 나파·소노마·윌래밋 대표 생산자에서 검색→생산자→와인→생산자 흐름과 모바일 레이아웃을 확인한다. 좌표는 추가하지 않았다. 전 생산자의 전체 카탈로그 수집은 미완료이고 운영 배포하지 않았다.

생산자 검색어가 연결된 밭 이름의 별칭과 함께 일치할 때 밭 10여 개가 생산자를 밀어내는 문제도 수정했다. 밭의 실제 이름 일치는 유지하고 생산자/별칭을 통한 간접 일치 점수만 낮춘다. 검색 기본 제한(12개)에서도 추가 생산자 전원이 한글 이름으로 검색되는지 검사한다.

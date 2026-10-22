# 이탈리아 원산지 표현 — 2026-10-22

## 범위와 승인

- 사용자 요청: 산지 데이터 수집 전에 등급 체계를 조사하고 표현 방식을 개발.
- 사용자 승인: 원산지 분류 / 지리 구분 / 와인별 규정을 분리하는 방향.
- 현재 로컬 구현: Barolo·Barbaresco·Chianti Classico·Etna 탐색과 분류, 공통 행정 참고 지도, 3D, 생산자 523곳·뀌베 788개·지리 명칭 387개, OSM 포도밭 참고면 7,470개를 연결했다. 상세 수집/보류/검증 상태는 `docs/italy-data-collection.md`와 두 import report를 따른다.
- 미구현/보류: 법정 원산지·MGA/UGA/Contrada 벡터, 명명 밭과 필지의 연결, 고해상도 위성, 단면·경사 분석, 운영 배포. 현재 3D는 수집 범위의 완전한 타일에서 TINITALY 1.1 10m, 나머지는 Mapzen Terrarium이며 4산지는 이탈리아 전체 지원을 뜻하지 않는다.

## 확인된 사실과 출처

| 구분 | 확인 | 표현에 미치는 영향 |
|---|---|---|
| DOCG / DOC / IGT | DOCG와 DOC는 EU DOP, IGT는 IGP에 대응하는 이탈리아 전통 표기 [MASAF](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/395) | 법정 원산지 분류로 표시. 맛·가격 순위나 밭별 크뤼 등급으로 바꾸지 않음 |
| Barolo MGA | 협회가 추가 지리 명칭과 생산 구역을 안내. 지방자치단체 전체와 일부만 포함되는 경우가 다름 [협회](https://www.langhevini.it/le-denominazioni-tutelate-dal-consorzio/barolo-docg/) · [MASAF 2026 규정 게시 페이지](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/24322) | 행정 마을, 생산 구역, MGA, 소유 필지를 구분. MGA를 1er/Grand Cru로 환산하지 않음 |
| Barbaresco MGA | 규정 제1조에 MGA 명칭, Riserva 및 Vigna 병기 규칙 [협회 규정 PDF](https://www.langhevini.it/wp-content/uploads/2019/05/DOCG-Barbaresco-.pdf) | MGA와 Riserva를 별개 필드에 표시 |
| Chianti Classico UGA | 2023 규정 제7조 제4항: 11개 UGA 및 Gran Selezione 라벨 사용. Lamole·Montefioralle·Vagliagli의 경과 규정과 기존 명칭 유지 선택 규정 [MASAF](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/20089) | UGA를 Gran Selezione 위의 품질 단계로 놓지 않음. 지리 구역과 개별 와인의 라벨 사용 자격은 별도 |
| Etna Contrada | 제1조: 추가 지리 명칭. Bianco Superiore의 별도 생산 구역은 제3조. Rosso Riserva와 Bianco Superiore를 구분 [협회 규정 PDF](https://thewinesofetna.com/wp-content/uploads/2023/03/DOC_ETNA___Disciplinare_28_02_23.pdf) | DOC에도 상세 지리 구분이 존재함. Superiore를 항상 숙성 기간만의 차이라고 설명하지 않음 |
| Classico / Riserva / Superiore / Vigna / Sottozona | 원산지 관련 구역과 생산·숙성·추적 요건을 나눔 [법률 238/2016, 제29~31조](https://www.gazzettaufficiale.it/eli/id/2016/12/28/16G00251/sg) · [2024 피에몬테 Vigna 명부 규정](https://www.regione.piemonte.it/governo/bollettino/abbonati/2024/40/attach/dda1700000745_10400.pdf) | 이름만으로 소유권 또는 공통 등급 단계 생성 금지. 개별 산지 규정 적용이 우선 |

### 확인 범위의 한계

- 법률 원 공포문과 개별 게시 규정은 확인 출처이지 법령 전체의 최신 통합본을 인증하는 자료가 아니다. 이번 UI는 개별 상품의 법적 인증 판정을 하지 않는다.
- Barolo 2026 게시 페이지와 협회 설명을 확인했으나 2026 PDF 전체 개정 대조는 미완료. 숙성 개월·허용 수확량·전체 MGA 건수를 구현에 넣지 않았다.
- Chianti Classico의 경과 규정은 원문을 확인했다. 일부 소개 자료의 일괄 `2027년부터` 설명을 그대로 확정하지 않았다. UI는 적용 대상과 경과 규정 존재만 설명하고, 개별 빈티지의 적격성을 판정하지 않는다.
- 후속 대량 수집에서 OSM ODbL 참고면과 일부 공공 GIS를 확보했다. 지도 PDF의 존재가 법정 벡터 재배포 허가를 뜻하지 않으며, 해당 법정 경계는 여전히 보류한다.

## 지도 표현 계약 — 경계 데이터 연결은 후속 단계

1. **탐색 위치 / 원산지 / 와인 정보 분리**: 피에몬테·토스카나 같은 탐색 지역을 DOCG와 같은 법정 단계로 표시하지 않는다. 산지 선택은 카메라·관련 메뉴만 바꾸며 다른 산지 데이터를 감추지 않는다.
2. **원산지 분류**: DOCG·DOC·IGT는 이름 옆 중립적인 문자 표기. DOCG를 더 진하고 높은 색으로 칠하는 보편 품질 척도는 사용하지 않는다.
3. **지리 구분**: 축척에 맞춰 원산지 → 확인된 세부 구역의 경계·이름을 보여준다. MGA/UGA/Contrada는 해당 산지의 용어를 유지한다. 마을이 반드시 모든 구역의 중간 부모가 되는 단일 트리는 만들지 않는다.
4. **면과 범례**: 색은 구역 식별용, 외곽선은 원산지 경계, 점선은 별도로 켠 행정 참고 경계. 실제 데이터 연결 전 팔레트·줌 수치를 확정하거나 임의 도형을 만들지 않는다. 중첩 원산지는 하나로 덮어 지우지 않고 선택 가능한 항목으로 구분한다.
5. **와인별 규정**: Riserva·Superiore·Gran Selezione는 와인 설명에 둔다. 지도에 일괄 등급 면으로 칠하지 않는다. 규정에 실제 별도 생산 구역이 있으면 그 근거로 별도 지리 정보 연결.
6. **Vigna / 생산자**: 확인한 이름·원료 연결·좌표·경계·소유권을 구분한다. 와이너리 주소로 밭 위치를 대체하지 않는다.
7. **데이터 없음**: 원산지에 지리 구분이 없는 것과 자료 미확보를 구분한다. 없는 경계의 줌·선택 버튼을 만들어 놓지 않는다.

이는 제품 표현 제안이지 이탈리아 전역에 동일하게 적용되는 법정 계층이라는 주장이 아니다.

## 구현과 재사용

- `content/origins.json`을 공통 원산지·지리 명칭 원장으로 사용한다. Go loader와 `/api/origins`, 웹 `origins.ts`가 같은 파일을 읽는다. `italy.ts`는 설명용 4산지를 필터링하며 `regions.ts`는 안정적인 ID로 참조한다.
- `OriginClassification`: 전달받은 사례만 렌더링하며 산지 이름 분기가 없다. 가이드와 기존 `RegionInfoPanel` 안에서 공통 사용한다.
- `regions.ts`의 탐색 box와 라벨 좌표는 편집상 카메라·이름 배치값이다. 법정 경계·밭의 좌표를 주장하지 않으며 점 마커나 임의 면을 생성하지 않는다.
- 전역 지도 이동 범위를 동쪽 19.2도까지, 최소 줌을 5로 확장해 이탈리아 행정 개요를 볼 수 있게 했다. 이탈리아 이름은 선택 산지와 무관하게 표시하고 클릭할 수 있다.
- 일반 지도: 브라우저가 `https://tile.openstreetmap.org/{z}/{x}/{y}.png`에서 현재 화면만 요청한다. 출처 링크와 기본 HTTP 캐시·Referer를 유지하며 선행 다운로드·오프라인 저장을 추가하지 않았다. [OSM 타일 정책](https://operations.osmfoundation.org/policies/tiles/)을 확인했다. 반복 브라우저 검사는 OSM 응답을 stub 처리하고 실타일 화면은 인앱 브라우저에서 별도 확인한다.
- 위성은 기존 공통 Esri z11 개요 배경을 유지한다. 산지 이동·패널 열기에서 배경·언어를 강제로 바꾸지 않는다. 수집한 TINITALY 1.1 10m 원본을 Web Mercator/Terrarium 타일 1,519개로 변환해 3D에 반영했다. 완전한 타일만 사용하고 개요·범위 밖·결측 타일은 Mapzen Terrarium으로 구분한다. 이탈리아 단면·경사 분석은 꺼 둔다.
- `ItalyGuide`: 기존 가이드에 포함. 산지 예시 선택은 설명만 바꾸며 지도 상태나 네트워크 지리 요청을 만들지 않음.
- 한국어 메시지는 기존 방식대로 영문 카탈로그와 함께 관리. 법정 표기와 고유명사·출처는 원문 유지.
- 기존 생산자↔뀌베↔장소 연결에 `origin` 참조, 지리 단위 ID와 와인 표기를 추가했다. 하나의 생산자가 복수 이탈리아 원산지 와인을 만들 수 있다. OSM 참고면은 기존 viewport API와 상세 패널을 재사용하며 선택 산지로 필터링하지 않는다. DB·운영 변경이나 범용 법규 엔진은 추가하지 않았다.

## 수용 조건과 검증

- 지도 도움말에서 바로 안내로 진입하고 긴 가이드의 해당 제목으로 이동한다.
- 4개 사례에서 세 필드와 올바른 지리 용어·와인 표기를 분리한다.
- DOCG와 DOC는 DOP, IGT는 IGP에 놓고 법정 분류를 단일 품질 순위로 표현하지 않는다.
- UGA 적용 제한·Etna 와인 유형별 조건·공식 출처·경계 미연결 상태를 읽을 수 있다.
- 한국어/영어, 데스크톱/모바일에서 사례 변경·출처 펼치기·키보드 조작·언어 유지·가로 넘침을 확인한다.

### 이력: 최초 분류 가이드 단계 검증 (후속 대량 수집 전)

- `cd web && npm run build`: TypeScript 검사와 최신 웹 빌드 통과. 기존 Vite 설정의 향후 native config loader 호환성 경고는 남아 있으며 이번 변경과 무관하다.
- `cd web && npx vitest run italy.test.tsx locale.test.ts regions.test.ts`: 3개 파일, 13개 테스트 통과.
- `CHROME=<chrome-headless-shell> node web/scripts/italy.mjs http://127.0.0.1:8090`: 통과. 4개 사례 × 2개 언어 × 2개 화면 크기, 도움말 진입·앵커 위치·출처 펼치기·언어 유지·가로 넘침을 assert했다. 키보드는 네이티브 select의 문자 탐색과 Tab/Enter 출처 열기로 검증했다. 최초 방향키 기반 검사는 macOS headless의 네이티브 팝업에서 선택이 바뀌지 않아 실패했고, UI 코드를 바꾸지 않고 OS 팝업 자동화가 필요 없는 실제 키보드 경로로 재검증했다.
- 현재 `127.0.0.1:8090` 로컬 서버가 새 빌드의 도움말 링크와 분류 화면을 제공하는 것을 브라우저에서 확인했다. PC 한국어와 모바일 영어 화면을 직접 살폈다. 캡처는 `.tmp/shots/italy/`에 있다.
- 새 화면 본문·보조문구 색 대비 16.69:1 / 8.13:1 / 7.28:1 확인. 기존 `styles.css` 색상·서체·페이지 폭을 유지했고 디자인 시스템 파일이나 프로젝트 전역 UI는 새로 만들지 않았다.
- UI detector의 경고 1개는 기존 이미지 자르기 컨트롤의 `border-top: 3px`로, 이번 변경 밖이라 수정하지 않았다.
- 읽기 전용 리뷰에서 수정이 필요한 현실적 문제 없음. Main이 최종 diff와 브라우저 결과를 확인했고 `git diff --check` 통과.
- 당시 미검증: 실제 휴대폰, 이탈리아 지도 이동·선택·레이어 흐름, 전체 법령 개정 대조. 서버·파이프라인 실행 코드는 바꾸지 않아 Go 전체 검사는 반복하지 않았다.
- 커밋·push·배포 없음.


### 이력: 최초 탐색 지도 단계 검증 (후속 대량 수집 전)

- 수용 조건: 4개 산지 버튼 → 해당 위치 이동, 다른 산지를 선택한 채 이탈리아로 이동해도 라벨 표시, 라벨 클릭·산지 정보 버튼 → 분리된 상세, 닫기 → 다른 산지, 일반 지도 선택 → 다른 산지 → 새로고침에도 배경·언어 유지.
- `npm run build` 및 관련 7개 파일의 37개 단위 테스트 통과. 신규 검사는 경계·등급 면을 만들지 않는 설정, 지도 이동 범위, 단일 공통 배경 소스와 저작권 표기, 한국어·영어 상세, 기존 장면 URL의 산지·배경 왕복을 확인한다.
- 인앱 브라우저의 실제 `127.0.0.1:8090`에서 바롤로 위성 배경과 DOCG 라벨, 일반 지도 OSM 실타일·저작권 표기, 분류 상세를 직접 확인했다. 열린 패널의 한국어→영어→한국어 전환에서도 검색창·상세·라벨의 산지명이 일치함을 확인했다.
- 모바일 영어 캡처 점검에서 검색창만 한국어 산지명을 유지하는 오류를 발견해 수정했다. 검색창의 비동기 상태 반영 후 실제 이름을 반드시 assert하는 회귀 검사를 추가했다. 화면 캡처는 `.tmp/shots/italy-map/`에 저장한다.
- `CHROME=<chrome-headless-shell> node web/scripts/italy-map.mjs http://127.0.0.1:8090`: 통과. 4개 산지 × 데스크톱/모바일 × 한국어/영어에서 이동·선택·검색창 표시·닫기·정보 버튼·배경 저장과 새로고침을 assert했다. 일반 지도 소스 연결 검사는 OSM 응답을 stub 처리한 것으로, 실제 타일 검증과 구분한다.
- `CHROME=<chrome-headless-shell> node web/scripts/italy.mjs http://127.0.0.1:8090`: 갱신한 가이드 검증도 통과.
- 상세 공유 객체는 기존 공유 유형을 확장하지 않았다. 장면 저장의 탐색 지역·카메라·배경은 지원하지만, 산지 정보 패널 자체는 공유 객체에 포함하지 않는다.
- 미검증/미구현: 실제 휴대폰 기기, 이탈리아 법정 경계·밭 데이터, 고해상도 위성, 전체 법령 개정 대조. 서버·파이프라인은 변경하지 않았다. 커밋·push·배포 없음.

## 후속 대량 수집 단계

최신 실수치·출처·재현 명령·검증·미완료는 `docs/italy-data-collection.md`, `docs/italy-import-report.json`, `docs/italy-vineyards-import-report.json`에 기록한다. 위 두 검증 이력의 당시 미구현/서버 미변경 설명은 후속 상태를 뜻하지 않는다.

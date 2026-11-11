# 샴파뉴 클릭 가능한 지적 필지 — 데이터와 AOC 연결

확인일: 2026-10-18. 운영 배포 전 로컬 구현. **AOC 인증 지도나 생산자 소유 지도 아님.**

## 사용하는 데이터

| 자료 | 사용 범위 | 조건 / 한계 |
| --- | --- | --- |
| [DGFiP / Etalab Cadastre](https://cadastre.data.gouv.fr/datasets/cadastre-etalab) | 2026-09-01 `parcelles`, `lieux_dits` | Licence Ouverte. 원본 필지 도형 유지, 소유자·품종 정보 없음 |
| [IGN BD TOPO](https://www.data.gouv.fr/datasets/bd-topo-r) | WFS `BDTOPO_V3:zone_de_vegetation`, `nature=Vigne` | Licence Ouverte 2.0. AI 판독 포함. 위치 정밀도 속성을 상세에 표시; 조회일과 촬영일은 다름 |
| [INAO 공개 도면 목록](https://inao.cognix.cloud/index.php/s/AfChDpBNxYPolzH) | `inventaire_etat_de_la_delimitation.xlsx`의 Champagne 도면 제공/작성 중 코뮌을 수집 범위로 사용 | 코뮌 목록은 개별 필지의 AOC 자격 증명이 아님. 과거 코뮌 코드 포함. 전체 샴파뉴 식재 필지의 완전한 목록으로 간주하지 않음 |

[Licence Ouverte 2.0](https://github.com/etalab/licence-ouverte/blob/master/LO.md)은 출처와 갱신일을 명시한 복제·변환·재배포 및 상업적 이용을 허용한다. 정부의 인증/보증을 암시하거나 정보의 의미를 왜곡하지 않는다. 실제 표시는 지도 크레딧과 필지 상세의 직접 원본 링크·기준일·조회일에 둔다.

## 처리와 UI 계약

- `content/champagne-communes.json`: 중복 코드를 정리한 321개 수집 대상. Excel에서 숫자로 저장된 Aisne 코드는 5자리로 정규화. 이름의 UTF-8/Windows-1252 인코딩 손상만 복구.
- `scripts/build_champagne.py`: 코뮌별 원본 수집 → EPSG:2154(Lambert-93) 면적 계산 → IGN Vigne와 **50% 이상** 중첩하는 지적 필지 선택. 이 50%는 UI 탐색 후보 선정 기준이지 법적/농학적 기준이 아니다. 가장자리 일부만 포도인 필지·미식재 AOC 토지는 빠질 수 있다.
- 중첩은 후보 선정에만 사용한다. 경계를 교집합으로 잘라 새로운 밭을 만들지 않는다. 리외디는 필지 면적의 5% 이상 중첩하는 지적도 지명 목록이며 독립 크뤼나 소유 관계를 뜻하지 않는다.
- 잘못된 지적 도형은 자동 보정하지 않고 제외 ID를 manifest의 `excluded_invalid`에 기록한다. 전체 코뮌 다운로드 실패·자료 없음·후보 없음은 `unavailable`로 남기며 빈 지도를 정상 수집으로 처리하지 않는다.
- 모든 필지 `aoc_status=unverified`. 품종·생산자·뀌베·그랑 크뤼 등급을 추론하지 않는다.
- 줌 12 이상이면 현재 화면과 필지 bbox가 겹치는 모든 제공 코뮌의 데이터를 자동으로 다운로드한다. 줌 14부터 리외디 경계와 이름, 줌 17부터 개별 지적 필지선과 필지 선택을 제공한다. 코뮌 선택은 필요 없으며 드롭다운은 지도 이동용이다. IGN 재배 구역은 녹색이며 개별 지적 필지선은 배경에 맞춘 얇은 선으로 표시한다. 상세에는 이름·면적을 표시하고 출처와 AOC 한계는 접힌 영역에 둔다.
- 산지 전환·화면 범위 변경 중 화면 밖 데이터 제거(선택한 필지의 코뮌은 유지), 요청 취소/재시도 지원. 언어 전환과 배경 지도 변경은 선택을 유지한다. 실제 DEM이 없어 3D 지형·경사 분석은 제공하지 않는다.

## INAO 재사용 조건: 확인 사실 / 남은 확인

1. [INAO 법적 고지](https://www.inao.gouv.fr/mentions-legales)의 사이트 공통 하단은 별도 표시가 없는 사이트 콘텐츠에 Etalab 2.0을 명시한다. 링크는 INAO 출처를 명시하고 iframe으로 끼워 넣지 않는 조건으로 허용한다. 재사용 담당자 지정 안내도 있다.
2. [도면 포털 안내](https://www.inao.gouv.fr/portail-plans-delimitation)는 공식 도면만 법적 경계 근거이고 공개 shape/Géoportail은 참고 자료라고 명시한다.
3. 실제 공개 포털의 `AIRE_PARCELLAIRE/par_appellation/AOC_CHAMPAGNE/51029_AVIZE`를 조회했다. 아비즈 자료는 **PDF만 있는 것이 아니라 TIFF 스캔 12개**(11개 세부 도엽 + 조립도)다. `51029_AVIZE_AOC_0055_M_TA_DF.tif`를 다운로드하여 도형과 승인 도장을 시각 확인했다. 현대 지적 폴리곤과 바로 조인할 수 있는 벡터 파일이 아니다.
4. 사이트 일반 라이선스를 확인했으므로 “INAO는 재사용 불가”라고 결론 내리지 않는다. 다만 별도 호스트의 개별 스캔 도면/원 지적도에 동일 조건이 적용되는지, 추가 고지와 최신 유효 도면 여부는 아직 확정하지 않았다. 현재 앱은 공식 도면을 복제·벡터화하지 않고 안내 페이지 링크만 제공한다.
5. 추가 확인 창구: 포털이 공개한 `service-delimitation@inao.gouv.fr`. 문의할 내용은 샴파뉴 3개 AOC 벡터 제공 여부, TIFF 벡터화/재배포 적용 라이선스, 도엽 효력일, 현행 지적 필지와의 매칭 자료다. **외부 문의는 아직 발송하지 않았다.**

## Champagne / Coteaux Champenois 연결

[2025-07-31 승인 Coteaux Champenois 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-d012f672-717a-4deb-a062-bfbdca83d46c/telechargement)의 제1장 IV는 1919년 법률과 코뮌별 별도 승인 도면, 지정 필지가 없는 예외 코뮌을 명시한다. 광역 코뮌 목록만으로 개별 필지 자격을 판정할 수 없다. [Champagne 제품 페이지](https://www.inao.gouv.fr/en/node/32212)에서도 2025년 승인 규정과 2026년 PNO를 분리해 제공한다. Champagne와 Coteaux Champenois를 동일한 지적 필지로 일괄 확정하는 연결은 구현하지 않는다.

## Rosé des Riceys의 AOC 연결

[INAO 제품 페이지](https://www.inao.gouv.fr/produit/rose-des-riceys-21050)가 연결하는 [2025-07-31 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-7d690585-c10d-43d0-b2a7-c49f19d2ea4f/telechargement) 제1장 IV.2를 확인했다.

- Les Riceys 코뮌 안의 Champagne 지정 필지 중, 토양·입지상 Rosé des Riceys에 부적합한 토지는 제외된다.
- 공식 경계 도면은 Les Riceys 시청에 비치하도록 규정한다.
- 따라서 INAO 목록의 `Aucune parcelle classée`만으로 Rosé des Riceys의 경계/지정 밭이 없다고 단정하면 안 된다. **Les Riceys 전체 혹은 모든 포도 재배 필지를 Rosé des Riceys로 자동 연결하지 않는다.**
- 2026년 PNO(변경안 의견수렴) 문서도 제품 페이지에 있으나 이를 이미 승인된 규정으로 혼동하지 않는다. 현재 구현에서는 어떤 필지의 생산 자격도 판정하지 않는다.

## 재현 / 산출물

```sh
uv run scripts/build_champagne.py
uv run --with shapely --with pyproj python -m unittest discover -s scripts -p test_champagne.py
CHROME=<chrome-headless-shell> node web/scripts/champagne.mjs http://127.0.0.1:8092
```

- 원본: `.data/raw/champagne/<insee>/` (git 제외).
- 결과: `.data/build/champagne/index.json`, `<insee>.json`, `<insee>.json.gz`, `<insee>.meta.json` (git 제외).
- 원본 다운로드만 캐시하며 도형 변환은 실행할 때마다 다시 계산한다. `.meta.json`은 코뮌별 수집 결과 기록이다. 원본 갱신 시 해당 코뮌 raw 캐시도 갱신한다.
- `--communes 51029,10317`은 **그 대상만 포함하는 manifest**를 만든다. 전체 수집 결과를 유지하려면 제한 옵션 없이 실행한다.
- 서버는 manifest에 `ready`로 등록된 5자리 코뮌 파일만 제공한다. upstream 프록시나 사용자 지정 경로 읽기는 없다. 배포 시 코드뿐 아니라 새 데이터 디렉터리도 필요하다.

### 수집 결과와 행정구역 정정

첫 전체 수집은 321개 조회 코드 중 308개에서 후보 필지를 생성했다. 나머지 11개는 필터를 만족하는 필지가 없고, 2개는 현행 지적도 URL이 404다. 이는 해당 지역에 포도밭이나 AOC가 없다는 결론이 아니다.

404인 Binson-et-Orquigny(51063), Villers-sous-Châtillon(51637)은 [INSEE](https://www.insee.fr/fr/statistiques/8643952?geo=COM-51457)에 따르면 Reuil과 함께 2023년 Cœur-de-la-Vallée(51457)로 합쳐졌다. 51457 지적도는 수집되었으며, [공식 행정구역 API](https://geo.api.gouv.fr/communes/51457?fields=code,nom)로 현행 이름을 확인해 표시명을 정정했다. 원 목록의 두 폐지 코드는 별도 데이터 미제공으로 유지하고 원 지적도 ID를 임의 변환하지 않는다.

## 구현 검증 결과

- 최종 생성: **308개 제공 코드, 탐색 후보 지적 필지 280,579개**. 잘못된 원본 도형 12개 제외. 전체 샴파뉴의 실제 밭 수가 아니다. 상세 누락 내역은 [수집 감사 결과](champagne-data-audit.json).
- Go 전체 테스트·`go vet`·staticcheck v0.8.2 통과. 기존 설치 staticcheck v0.4.7은 도구 자체 오류가 발생하여 프로젝트 임시 디렉터리에 최신 버전을 설치해 재검사했다.
- 웹 production build 및 Vitest 32개 통과. Python 2개 검사 통과: 중첩 계산, 전체 필지 ID 중복/면적/중첩률/AOC 미확인 상태, 아비즈·레 리세 원본 도형 동일성.
- `champagne.mjs`: 실제 필지 클릭, 기본 코뮌 경계·라벨 표시와 경계 클릭, 한국어/영어와 선택 유지, 배경 지도 변경, 레이어 토글, 503 재시도와 이전 데이터 제거, 산지 전환, 모바일 필지 클릭 통과.
- `rhone-language.mjs`: 기존 부르고뉴 121·보르도 42·론 54개 드롭다운과 론 상세의 영어/모바일 회귀 통과.
- localhost:8092에서 미리보기. 기존 :8091은 변경하지 않았다. 커밋·머지·운영 배포·외부 문의 발송은 하지 않았다.

## 기본 코뮌 경계와 라벨

- 샴파뉴 진입 시 제공 가능한 코뮌의 **행정 경계**와 이름을 기본 표시한다. 점이나 필지 bounding box를 경계로 대신 사용하지 않는다.
- 출처: [Cadastre Etalab communes](https://cadastre.data.gouv.fr/datasets/cadastre-etalab), 2026-09-01, Licence Ouverte. 같은 판본의 `cadastre-{code}-communes.json.gz` 원본 Polygon/MultiPolygon을 변형 없이 사용한다.
- 코뮌 행정 경계는 포도밭의 식재 범위나 INAO AOC 인정 경계가 아니다. 범례에 이를 구분한다.
- 경계 내부를 클릭하면 해당 코뮌으로 지도를 이동한다. 이동·확대가 끝나면 화면에 걸친 모든 제공 코뮌의 지적 필지·IGN 포도 재배 구역을 자동으로 가져온다. 필지 클릭을 코뮌 클릭보다 우선하고, 확대 후에도 코뮌 라벨 레이어를 유지한다. 이름이 겹칠 때는 지도 엔진의 충돌 회피를 사용한다.
- 개요 데이터는 `index.json`의 `boundaries` FeatureCollection에 저장하며 산지 목록과 함께 가져온다. 모든 필지를 한꺼번에 내려받지 않는다.
- 기존 필지 결과를 재계산하지 않고 경계만 갱신: `uv run scripts/build_champagne.py --boundaries-only`. 전체 빌드도 경계를 함께 생성한다. 다운로드 실패 시 기존 index는 덮어쓰지 않는다.

- 경계 추가 후 검증: 308개 코뮌 경계가 원본 도형과 동일함을 확인했다. Python 2개 검사, 웹 빌드·32개 단위 테스트, 데스크톱/모바일 기본 경계·라벨·실제 클릭·언어 전환·레이어 토글·배경 지도 변경·재시도 검사를 통과했다.


## 화면 범위 기반 필지 탐색

- 줌 12 미만에서는 지역·코뮌을 표시하고, 줌 12 이상에서는 화면에 걸친 코뮌의 상세 데이터를 요청한다. 실제 경계 노출은 리외디(줌 14+)와 개별 필지(줌 17+)를 구분한다. 미수집/필터 제외 필지까지 모두 존재한다는 뜻은 아니다.
- 네트워크 요청은 동시 4개로 제한하고 화면 이동 시 이전 요청을 취소한다. 캐시는 24개 코뮌까지 유지하되 현재 화면과 선택된 필지에 필요한 코뮌은 제외하지 않는다.
- 한 코뮌 요청 실패가 다른 코뮌 표시를 막지 않는다. 실패한 부분은 재시도할 수 있으며 정상 응답은 재사용한다.
- X 173 같은 표기는 지적 구획(section) X의 필지 번호 173이다. 현재 UI에서는 필지 번호를 숨기며, 이름이 없으면 “이름 미등록 밭”으로 표시한다.
- 상시 안내 배지 두 개는 제거했다. 로딩·부분 실패만 일시적으로 표시하고 AOC 미확인 및 출처는 범례·상세 패널에 유지한다.


## 2026-10-18 탐색 UI 적용

- 미선택 상태의 줌 14 이상에서 Etalab 리외디 이름표를 자동 표시한다. 308개 코뮌에 8,730개 라벨 포인트를 생성했다. 이름 문자열의 고유 개수나 법적 크뤼 수가 아니다.
- 라벨 위치는 원 지명 구역과 실제 표시 필지의 교차 영역 안의 대표점이다. 라벨 클릭은 그 필지를 선택한다. 이름이 같다는 이유로 서로 다른 코뮌을 합치지 않는다.
- 필지 번호는 툴팁·제목·상세에서 숨기고 내부 식별자로만 사용한다. 이름 없는 필지는 “이름 미등록 밭”으로 표시한다.
- --labels-only로 기존 지적 필지 파일에 이름표를 추가할 수 있다. 전체 빌드도 같은 함수를 사용한다.
- 주요 4개 지역과 세잔·비트리아·몽괴는 탐색용 포인트와 카메라 범위다. 임의의 법적 AOC 폴리곤을 만들지 않았다.
- 전체(줌 10.5 미만) 지역, 마을(10.5 이상), 리외디(14 이상)의 라벨 계층을 사용한다. 바탕 지도 라벨보다 위에 배치한다. 코뮌 이름은 UI 언어와 무관하게 원어로 통일한다.
- 배경 지도는 모든 산지에서 공통 선택을 사용한다. 산지 전환으로 변경하지 않으며 마지막 사용자 선택을 로컬에 저장한다. 샴파뉴만의 위성 채도·대비 변경은 제거했다.
- content/champagne-guide.json은 지역 설명·색·출처를 담는다. 지도 색, 지역별 제공 마을 목록, 마을 상세의 소속 지역은 모두 content/champagne-districts.json을 사용한다. 지역 소속 미확인 코뮌은 목록에 임의 배정하지 않는다.
- 생산자·뀌베는 기존 공통 content/producers.json, 장소 참조 commune:<INSEE>로 연결했다. 피에르 페테르/Les Chétillons, 피에르 지모네/Chouilly Grand Cru·Cuis 1er Cru, 볼랭저/La Côte aux Enfants 스틸 레드를 생산자 공식 출처로 확인했다. 특정 지도 필지의 소유권은 연결하지 않았다.
- Grand Cru/Premier Cru는 공식 상품·생산자 자료에서 확인한 대표 마을만 표시한다. 과거 44개·현행 42개처럼 자료별 총계 차이와 옛 코뮌 대응을 해결하지 않은 채 전체 등급표로 확장하지 않는다.
- 제외 유지: 출처 없는 지역 품질 서열, 불필요한 시험 암기 정보, 생산자 소유·필지 AOC 자격 추정.

### 추가 콘텐츠 출처

- 지역·품종·지형: https://www.champagne.fr/en/about-champagne/a-great-blended-wine/the-champagne-region
- 지반: https://www.champagne.fr/en/about-champagne/the-champagne-terroir/champagne-and-its-soil
- 비트리아: https://www.champagne.fr/fr/visiter-la-champagne/routes-touristiques-de-champagne/coteaux-vitryats
- 몽괴: https://www.champagne-velut.fr/reveler/
- 등급 해설: https://www.champagne.fr/fr/foire-aux-questions-champagne
- 기획·대표 마을 분류 참고(secondary): https://yourownwineencyclopedia.com/regions/champagne
- 개별 생산자·뀌베 근거는 producers.json의 source_url, sources에 기록한다.

### 지역별 색 구분 (2026-10-18)
- UMC의 17개 terroir별 코뮌 목록(319행)을 현재 경계의 이름과 대조했다. 출처 URL과 이름 대응은 content/champagne-districts.json에 보존한다.
- 308개 제공 경계 중 306개를 7개 탐색 지역 색으로 표시한다. UMC의 Côte des Blancs 광역 분류에서 Sézannais, Vitryat, Montgueux는 기존 탐색 단계와 동일하게 분리했다. Val du Petit Morin은 Côte des Blancs에 유지한다.
- 동명 Bligny(Aube/Marne)는 코드를 구별했다. 합병 코뮌 대응 근거는 identity_source로 기록했다.
- 미확인: Cœur-de-la-Vallée(51457), Serval(02715). 거리나 카메라 bbox로 추정하지 않고 회색으로 표시한다.
- 색칠되는 면은 코뮌 행정 경계이며 AOC 포도밭 경계가 아니다. 지역 색은 면·경계·필지선·지역 라벨·범례에 공통 적용한다.
- 검증: 웹 빌드, Vitest 35개, 실제 브라우저에서 306개 색 적용 및 7개 지역색+미분류 회색 확인.

### 산지 간 UX 일관성 수정
- 샴파뉴 경계·지역 라벨은 선택한 산지와 무관하게 표시한다. 필지 데이터는 지도에 보이는 코뮌과 줌으로만 요청한다.
- 코뮌 이름은 드롭다운·지도·패널에서 원어로 통일한다. 주요 지역 설명의 한국어 지원은 유지한다.
- 배경 선택은 산지 이동과 분리하고 새로고침에도 유지한다. 저장된 일반 지도를 열 때 위성을 먼저 띄우지 않는다.
- champagne-consistency.mjs: 부르고뉴 선택 상태의 샴파뉴 필지 로딩, 원어 코뮌, 위성 색 보존, 산지 전환 및 새로고침 시 배경 유지 검사.

### 분류 통합 및 최신 회귀 검증 (2026-10-18)
- 대표 마을만 사용하던 중복 분류 배열을 제거했다. 지역 패널에는 동일 분류 데이터에서 소속이 확인되고 경계가 제공되는 모든 마을을 원어순으로 표시한다. 마을 상세는 같은 분류의 지역 설명과 해당 UMC 출처로 연결한다.
- 최신 웹 빌드 및 Vitest 36개 통과. 전체 분류 항목의 지도 색·상세 소속·출처 일치 단위 검사 포함.
- champagne-guide.mjs: 지역별 전체 제공 마을 수 일치, 마을→뀌베, 미선택 리외디 표시·클릭, 영어 출처 설명 검사.
- champagne-consistency.mjs: 다른 산지 선택 상태에서도 샴파뉴 표시, 원어 코뮌, 배경 선택의 산지 이동·새로고침 유지 검사 통과.
- champagne.mjs: 데스크톱·모바일 필지 클릭, 한영 전환, 레이어·배경 전환, 자동 다중 코뮌 로딩 및 실패 재시도 검사 통과.
- rhone-language.mjs: 데스크톱·모바일에서 부르고뉴·보르도·론 드롭다운과 론 상세·언어 전환 회귀 검사 통과.
- 이 검증은 로컬 구현에 대한 것이다. 데이터 미확인 항목·INAO 조건·콘텐츠 확대는 TODO에 유지하며 커밋·운영 배포는 수행하지 않았다.

### 콘텐츠 확장 제외 후속 조사 (2026-10-18)
이 절이 이전 회차의 미확인 수치보다 우선한다. 상세 수치: champagne-followup-audit.json.

- **Cœur-de-la-Vallée 해결:** [INSEE 합병 이력](https://www.insee.fr/fr/statistiques/2011101?geo=COM-51457)으로 Binson-et-Orquigny·Reuil·Villers-sous-Châtillon의 합병을 확인했다. [UMC Marne Rive Droite 목록](https://maisons-champagne.com/fr/appellation/aire-geographique/vallee-de-la-marne/?terroir=8)에 세 마을 모두 있다. 현행 51457을 Marne로 연결하여 308개 제공 코뮌 중 **307개 분류, 1개 미분류**다.
- **Serval(02715) 보류:** UMC 목록에서 소속을 확인하지 못했다. INAO 도면 목록에 등장하거나 지적도와 IGN 재배 구역이 겹친다는 사실만으로 AOC 인정 또는 7개 지역 소속을 판정할 수 없다. 회색과 AOC 미확인을 유지한다.
- **옛 코드 2개:** 51063·51637은 현행 51457로 대체되었다. 원 수집 기록·필지 ID는 보존하고 사용자 드롭다운의 중복·비활성 옛 마을만 제거한다. 현행 Cœur-de-la-Vallée에서 제공한다.
- **나머지 11개:** 현재 캐시를 재계산했다. 10개는 해당 수집 bbox에 IGN Vigne 피처가 0개다. Les Septvallons(02439)는 bbox 안에 피처 1개가 있으나 유효 지적 필지와 겹치는 면적이 0이다. 단순히 50% 기준을 낮춰 해결할 문제가 아니다. 표시 문구를 “표시할 필지 없음”으로 구분했다. **현실에 포도밭이 없다는 판정은 아니다.** 원천 식재 데이터 보완이 필요하다.

#### INAO 재사용·AOC 연결 재확인
- [data.gouv.fr INAO 데이터셋 API](https://www.data.gouv.fr/api/1/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/)의 라이선스는 fr-lo이며 최신 SHP 리소스는 2026-10-12 버전이다. 로컬의 같은 날짜 DBF를 전수 조회했으며 app·denom 필드에 Champagne, Coteaux Champenois, Rosé des Riceys에 해당하는 레코드가 없었다. 다른 산지에 있는 Champagne/Champagne-sur-Loue라는 코뮌 이름 5건은 구별하여 제외했다.
- [INAO 법적 고지](https://www.inao.gouv.fr/mentions-legales)의 실제 HTML 하단에서 별도 표시 없는 콘텐츠에 대한 Etalab 2.0 안내를 다시 확인했다. 본문의 링크 허용 조건과 별도 호스트 TIFF 스캔의 재배포 조건은 동일한 질문이 아니다.
- [공식 도면 포털 안내](https://www.inao.gouv.fr/portail-plans-delimitation)는 법적 기준인 도면과 참고용 벡터를 구분한다. 공개 벡터의 사용 조건을 확인했다고 해서 존재하지 않는 샴파뉴 벡터나 현대 지적 필지 조인을 만들 수는 없다.
- 따라서 개별 스캔의 추가 조건·효력·현행 지적도 매칭 자료는 **INAO 확인 대기**다. 현재 제품은 공식 도면 링크만 제공하고 필지 AOC 자격은 계속 미확인으로 둔다. 콘텐츠·생산자·뀌베 추가는 이번 범위에서 제외했다.
- 이번에 로컬의 champagne-cdc-2025.pdf가 빈 파일임을 발견했다. 이 파일은 규정 검증 근거로 사용하지 않았다. 앞선 문서의 공식 링크와 이번에 실제 확인한 데이터셋·포털 근거를 구분한다.

#### 외부 확인이 필요한 질문 (미발송)
수신 후보: service-delimitation@inao.gouv.fr.
1. Champagne·Coteaux Champenois·Rosé des Riceys의 재사용 가능한 최신 벡터/필지 식별 목록이 별도로 있는가?
2. 공개 포털의 TIFF 도엽을 지리참조·벡터화하여 웹에 제공할 때 적용되는 라이선스, 원 지적도 권리, 필수 표기는 무엇인가?
3. 현행 효력이 있는 도엽 버전과 현대 지적 필지 코드의 대응표를 받을 수 있는가?
4. Serval(02715)의 현재 도면 제공·필지 지정 상태를 어디에서 확인할 수 있는가?

외부 문의는 발송하지 않았다. 답변 없이 자격·재배포 가능 여부를 확정하지 않는다.

## 리외디 경계와 뀌베 연결 (2026-11-11, 로컬)

- Etalab 2026-09-01 원본에서 표시 후보 지적 필지와 겹쳐 기존 라벨을 갖는 리외디의 **원본 면**을 보존한다. 308개 코뮌에서 리외디 면 8,730개를 생성했다. 기존 280,579개 후보 지적 필지와 308개 코뮌 경계는 변경하지 않는다. 리외디 면은 식재 면이나 AOC 경계, 생산자 소유 경계가 아니다.
- 줌 14부터 리외디 면 경계·라벨을 보이고, 선택한 구역만 채움과 굵은 선으로 강조한다. 개별 지적 필지선은 줌 17부터 표시한다. 기존 줌 12+의 화면 범위 요청 및 배경 지도 선택은 유지한다.
- `lieu_areas`(코뮌 API)와 `<INSEE>.lieux.json`(서버 장소 참조용 이름·범위)을 함께 만든다. 동일 코뮌 안의 동명 구역은 합치지 않는다. 기준일 내에서 중복되지 않는 지명은 정규화한 이름과 INSEE 코드로 참조한다. 원본 판본 갱신 시 콘텐츠의 장소 참조를 검증한다.
- 첫 검증 연결: Aÿ의 **La Côte aux Enfants** ↔ Bollinger의 [Champagne](https://www.champagne-bollinger.com/en/the-collection/cote-enfants-champagne/)와 [Coteaux Champenois 레드](https://www.champagne-bollinger.com/en/the-collection/cote-enfants/). 링크는 원료 포도가 나온 지명 구역으로 이동하며, 개별 포도 수확 필지나 소유 면을 특정하지 않는다. 기존 마을 상세에서도 두 와인을 계속 조회할 수 있다.
- Pierre Péters의 [Les Chétillons](https://www.champagne-peters.com/fr/cuvee-les-chetillons)은 생산자가 해당 지명에서 세 구획의 포도를 쓴다고 밝힌다. Etalab의 `CHÉTILLON`과 `CHETILLON DE HAUT` 중 어떤 원본 폴리곤을 연결할지 확인되지 않아 기존 Le Mesnil-sur-Oger 연결을 유지한다. Écueil의 Les Glaises는 지도 경계만 표시한다.
- 기존 전체 데이터를 보존한 채 재생성: `uv run scripts/build_champagne.py --labels-only`. 소수 코뮌만 갱신할 경우 `--labels-only --communes 51030,51225`를 사용한다(기존 manifest 유지). 코드 배포 전에 리외디 인덱스가 포함된 데이터를 배포해야 한다. 별도 승인 없는 운영 변경은 하지 않는다.
- 브라우저 검사: `CHROME=… node web/scripts/champagne-lieux.mjs http://127.0.0.1:8192`.

## Écueil 생산자 핀 (2026-11-11, 로컬)

| 생산자 | 등록 유형 근거 | 셀러 주소 근거 | BAN 번지 대조 |
| --- | --- | --- | --- |
| Lacourte-Godbillon | [생산자 기술자료](https://www.champagne-lacourte-godbillon.com/Medias/FICHE-LACOURTE-MILLESIME2009-FR.p1.pdf), [공식 생산 철학](https://www.champagne-lacourte-godbillon.com/fr/philosophie-2-c.aspx): RM | [공식 방문 안내](https://www.champagne-lacourte-godbillon.com/contact.aspx): 16 Rue des Aillys | `51225_0005_00016` |
| Louis Brochet | [생산자 공식 소개](https://www.champagne-brochet.com/): RM | [공식 셀러 투어](https://www.champagne-brochet.com/oenotourisme/): 12 Rue de Villers aux Noeuds | `51225_0129_00012` |
| Nicolas Maillart | [수입사 상품 명부](https://www.toyotsu-shokuryo.com/wp-content/uploads/2207_wine_list_1.pdf), [Essi Avellan 생산자 자료](https://essiavellan.com/producer/nicolas-maillart/), [2026년 유통사 자료](https://www.leaandsandeman.co.uk/wine/NICOLAS-MAILLART-Platine-Extra-Brut-1er-Cru-NV-disgorged-March-2026-109211-00.html?pack=61594): NM | [Comité Champagne 셀러 명부](https://www.champagne.fr/fr/visiter-la-champagne/annuaire-caves-champagne/champagne-nicolas-maillart): 5 Rue de Villers aux Noeuds | `51225_0129_00005` |

- 좌표는 [IGN Géoplateforme 주소 검색](https://data.geopf.fr/geocodage/search)에서 INSEE `51225`와 각 번지가 일치하는 `housenumber`만 사용했다. 출입구 실측점이나 포도밭 소유 위치가 아니다. 등급이 아닌 생산자 등록 유형을 뜻한다.
- 기존 생산자 위치 레이어에서 줌 16 이상에 RM·NM 핀, 줌 17 이상에 충돌하지 않는 이름을 표시한다. 개별 핀은 기존 생산자 상세로 연결하며, 뀌베는 이번 범위에서 추가하지 않았다.
- Lacourte-Guillemart는 [유통사 자료의 RM](https://www.champagner.world/lacourte-guillemart-cuvee-tradition-brut-premier-cru)과 [과거 조사 자료의 RC](https://winetomas.wordpress.com/2014/10/12/champagne-village-profile-ecueil-a-premier-cru-village-in-the-petite-montagne-de-reims/)가 엇갈려 직접 등록 근거 확인 전 보류했다. Écueil 전체 생산자 명부를 구축한 것은 아니다.

### Écueil 추가 조사: 5곳 (2026-11-11)

| 생산자 | 등록 유형 근거 | 셀러·도멘 주소 근거 | BAN 번지 대조 |
| --- | --- | --- | --- |
| Brice Allouchery | [유통사 생산자 자료](https://succul.fr/en/pages/champagne-brice-allouchery): RM | [생산자 방문 안내](https://www.champagnebriceallouchery.fr/rencontre/)와 [동일 사업체의 셀러 안내](https://champagne-allouchery-courleux.fr/contact-acces.html/fr): 14 Rue de Villers aux Noeuds | `51225_0129_00014` |
| A. Perrard | [생산자 공식 소개](https://www.champagneperrard.fr/): RM | 공식 주소와 [셀러 안내](https://www.vin-vigne.com/vin-champagne/champagne-perrard-trichet.html)의 주소·전화 일치: 1 Rue de l’Église | `51225_0057_00001` |
| Meyel-Bernardon | [생산자 공식 소개](https://www.champagne-meyel-bernardon.fr/): RM | [생산자 도멘 방문 안내](https://www.champagne-meyel-bernardon.com/pour-venir-nous-voir): 6 Rue de l’Église | `51225_0057_00006` |
| Frédéric Savart | [프랑스 BODACC 사업 등록](https://www.bodacc.fr/telechargements/COMMERCIALES/PDF/B/BODACC-B_20150213_0001_p000.pdf)과 [2025년 유통 명부](https://www.capobiancowine.it/wp-content/uploads/2025/10/Listino-Ottobre-Distribuition-2025.pdf): NM | [생산자 협회 명부](https://lesartisansduchampagne.com/wp-content/uploads/2025/03/Livret2024-20240326.pdf)와 [셀러 프로필](https://www.plus-de-bulles.com/fr/128-champagne-savart/c/le-champagne-savart-en-chiffres): 1 Chemin de Sacy | `51225_0111_00001` |
| Émilien Allouchery | [현행 자체 브랜드 유통사 자료](https://succul.fr/pages/champagne-emilien-allouchery) 및 [셀러 방문 인터뷰](https://lesbulles.wine/pages/champagne-emilien-allouchery-winzerportrat): RM | [도멘 방문 안내](https://alloucheryperseval.com/accueil.php)의 번지와 [마른 주청 자료](https://www.marne.gouv.fr/content/download/14045/96826/file/liste_attestations_ma) 대조: 11 Rue de l’Église (생산자 사이트 우편번호 오기, BAN은 51500) | `51225_0057_00011` |

- 기존 3곳을 포함해 **RM 6곳, NM 2곳**. Émilien의 자체 브랜드에만 확인한 RM을 적용했으며, 옛 Allouchery-Perseval 병의 유형을 소급 분류하지 않는다. 같은 생산자의 옛 상호는 별도 핀으로 추가하지 않았다. 새 뀌베나 소유 경계는 추가하지 않았다.
- Leclère-Pointillart와 Macquart-Lorette는 RM·RC 자료가 엇갈려 보류했다. Desbordes-Amiaud는 생산자 자료에서 RM을 확인했지만, 현재 Écueil 셀러와 Épernay 판매처를 명확히 대조하기 전에는 핀을 추가하지 않는다.

## RVF 공개 생산자 명부 수록 (2026-11-11, 로컬)

- 출처는 [La Revue du vin de France 생산자 명부](https://www.larvf.com/domaines/)와 [생산자 프로필 사이트맵](https://www.larvf.com/sitemap-1002-1.xml)이다. A–Z와 #의 공개 색인 27개에서 고유 프로필 8,879개, 사이트맵에서 9,139개를 확인했다(색인 ID가 사이트맵에 포함됨). 올해 인쇄 가이드의 선정·별점 목록과는 다른 범위다.
- Champagne 전용 섹션 및 Champagne 표기가 있는 페이지, 공용 섹션과 섹션 없는 페이지 등 **2,573개 후보 프로필**의 공개 정보를 대조했다. URL이 샴파뉴 외 지역 전용 섹션이고 이름·URL에도 Champagne 표시가 없는 나머지는 상세를 재조회하지 않았다. 지역 필드가 없는 **Petit & Bajan**은 [생산자 공식 자료](https://www.champagne-petit-et-bajan.fr/fr_contact)로 확인했다. 그 외 지역 필드가 없거나 명부로 돌아가는 후보는 스위스·부르고뉴·론·랑그도크로 식별되어 제외했다.
- 샴파뉴로 확인된 **RVF 프로필 537개**를 모두 WineGIS 레코드에 연결했다. 동일 생산자로 확인된 Déhu 및 Hostomme의 중복 페이지 2개는 별도 생산자를 만들지 않고 출처·검색 별칭으로 연결했다. **535개 레코드** 중 기존 **25곳**은 유지·연결하고, **510곳**은 신규 등록했다. RVF 외 기존 7곳도 보존하여 전체 샴파뉴 목록은 **542개**다.
- [RVF 프로필 ↔ WineGIS ID 대조표](champagne-rvf-directory-2026-11-11.csv)로 각 원문을 확인할 수 있다. 이름과 확인된 코뮌만 사용했으며 코뮌이 없는 프로필 37개는 대조표에 빈값으로 남겼다. 리뷰·평점·뀌베·영업 상태는 가져오지 않았다.
- **RVF 등재는 RM/NM 등록의 증거가 아니다.** 초기 명부 수록 시점에는 신규 항목을 검색·상세에만 추가하고 기존 지도 핀 8곳을 유지했다. 후속 검증과 핀 추가는 아래에 기록했다.

- 로컬 검증: 서비스 시작, 생산자 API에서 542개와 핀 8개 대조, RVF 원문 표기 537개로 검색해 모두 연결된 생산자 ID를 반환하는지 확인, 대표 상세 5개 확인. 운영 미배포.

## RVF 생산자 등록 유형·셀러 위치 대조 (2026-11-11, 로컬)

- [확인된 지도 핀](champagne-rvf-registration-audit-2026-11-11.csv)과 [미표시 생산자·사유](champagne-rvf-registration-unverified-2026-11-11.csv)는 RVF 프로필 537개에 연결된 생산자 535곳을 모두 포함한다. 최초 대조 시점에는 `new` 69곳(RM 45·NM 24), `existing` 4곳(RM 2·NM 2), `hold` 462곳이다. RVF 밖의 기존 핀 4곳은 그대로라 샴파뉴 전체 핀은 77곳이다. 핀은 줌 16부터, 이름은 줌 17부터 표시한다.
- [Comité Champagne의 라벨 안내](https://www.champagne.fr/en/about-champagne/a-great-blended-wine/champagne-bottles-bottling)에 따른 전문 등록 유형이다. 생산자가 직접 명시한 유형 또는 서로 다른 두 공개 출처에서 같은 유형을 명시한 경우만 신규 핀에 사용했다. RVF 등재나 `Maison`·`Vigneron` 표기는 유형의 증거가 아니다. 공개 전문 자료를 대조한 결과이며 Comité Champagne의 전체 등록 원장을 확인한 것은 아니다. 등록 유형 출처가 엇갈리면 신규 핀을 만들지 않았다.
- 셀러 위치는 [Comité Champagne 셀러 안내](https://www.champagne.fr/fr/visiter-la-champagne/annuaire-caves-champagne), 생산자·공공 방문 안내, 또는 RVF가 방문 가능하다고 명시하고 별도 자료도 동일 주소를 제공하는 경우로 한정했다. 셀러 주소는 IGN의 [주소 지오코딩 서비스](https://geoservices.ign.fr/documentation/services/api-et-services-ogc/geocodage)에서 BAN 번지·도로·코뮌을 대조했다. 사업자 등록 주소·판매처·마을 중심점으로 대체하지 않았다.
- RVF 프로필 537개, Comité Champagne 프랑스어 셀러 페이지 540개, [Champagne7](https://champagne7.com/maisons/)의 명칭 후보 457개 중 생산자명을 읽을 수 있는 456개, [Champagne-Guy](https://champagne-guy.com/blog/fr/haeuser/) 프로필 227개, [ChampagneGuide](https://www.champagneguide.net/producers/)의 유형 표시 카드 158개를 명칭·코뮌·공식 사이트로 대조했다. 일부는 생산자 공식 자료와 공공 방문 안내도 개별 확인했다. 출처 미확인은 등록되지 않았거나 셀러가 없다는 뜻이 아니다.
- 미표시 목록에서 개별 사유와 확인된 출처를 볼 수 있다. 대표 사유는 셀러 주소 미확인 292곳, RM·NM 유형의 교차 근거 부족 236곳, 유형 표기 미발견 120곳, 자료 간 유형 충돌 20곳이다(사유 중복 가능). CM·RC 등 다른 유형이 확인된 곳도 이 레이어의 대상은 아니다.
- 로컬 검증: 목록 API에서 RVF 535곳과 샴파뉴 핀 77곳 대조, RVF 핀 73곳의 상세 API에서 유형·주소·좌표·출처 대조, 미표시 462곳에 핀 좌표가 없는지 확인. 브라우저에서 신규 RM·NM 핀의 줌 16 전후 표시와 상세 진입(데스크톱·모바일), 기존 Écueil 핀(한·영 데스크톱, 일 모바일) 검증. 운영 미배포.

### Google 지도 후속 대조 (2026-11-11, 로컬)

- 직전 미표시 462곳 중 **RM·NM 근거가 있고 주소 때문에 보류한 24곳**을 Google 지도에서 이름·코뮌으로 개별 재검색했다. [후속 대조 기록](champagne-rvf-google-maps-followup-2026-11-11.csv)에 장소 링크, 교차 출처, 처리 결과를 남겼다. Google 지도는 장소 대조에만 사용했으며 지도에 표시하는 좌표는 기존과 동일하게 BAN 번지 결과를 사용했다.
- **15곳(RM 11·NM 4)을 추가**했다. Chartogne-Taillet은 공식 37–39번 중 Google 지도 장소에 표시된 39번을 BAN에서 확인했고, Didier-Ducos와 Franck Pascal은 BAN의 붙여 쓴 `bis` 표기가 같은 번지임을 확인했다. 주소를 새로 확인한 곳에는 Laherte Frères, Vilmart, Cattier, Jacquesson도 포함된다.
- 다시 확인한 9곳은 보류했다. 예를 들어 Philipponnat의 실제 셀러는 Mareuil-sur-Aÿ에 있지만, BAN은 같은 번지를 합병 코뮌의 다른 마을인 Bisseuil로 반환했다. Salon과 Delamotte의 개별 셀러는 공동 주소만으로 나누지 않았고, Charles Heidsieck 검색에 나온 Piper-Heidsieck도 대체하지 않았다.
- 갱신된 [표시 목록](champagne-rvf-registration-audit-2026-11-11.csv)은 RVF 생산자 88곳, [미표시 목록](champagne-rvf-registration-unverified-2026-11-11.csv)은 447곳이다. 이 중 438곳은 이번에 Google 지도로 재검색하지 않았다. RVF 밖 4곳을 합친 샴파뉴 전체 핀은 92곳이다. 표시 줌 정책은 그대로이며 운영에는 배포하지 않았다.

### Google 지도 후속 대조 2차 (2026-11-11, 로컬)

- 1차에 남은 438곳 중 **등록 유형 근거가 있고 셀러 위치만 보류된 26곳 전부**를 Google 지도에서 개별 검색했다. 공개 셀러 출처와 BAN 번지가 확인된 **10곳을 추가**, 나머지 **16곳은 보류**했다. 예: Coessens는 Google 지도 8번을 쓰지 않고 생산자 직거래 안내·RVF·BAN에 일치하는 6번을 사용했다. Marie-Noëlle Ledru는 지도에 장소가 남아 있지만 생산자의 은퇴가 확인되어 현행 셀러 핀을 만들지 않았다.
- [누적 후속 대조 기록](champagne-rvf-google-maps-followup-2026-11-11.csv)은 50곳(추가 25곳, 보류 25곳)이다. [표시 목록](champagne-rvf-registration-audit-2026-11-11.csv)은 RVF 98곳, [미표시 목록](champagne-rvf-registration-unverified-2026-11-11.csv)은 437곳이다. 미표시 목록의 `google_maps_review`로 실제 재검색 후 보류(`reviewed_held` 25곳)와 미검색(`not_searched` 412곳)을 구분한다. 미검색 행에는 기존 등록 유형 관련 미확인·충돌·대상 외 사유를 유지했다. Google 지도 결과를 일괄 추출하지 않았으며 새 핀 좌표는 모두 BAN에서 가져왔다.

### Google 지도 순차 대조 3차 (2026-11-11, 로컬)

- 미검색 412곳의 앞 32곳(A. Lamblot–Bernard Naudé)을 목록 순서대로 Google 지도에서 개별 검색했다. 생산자별 등록 유형과 실제 셀러를 별도로 확인해 **13곳(RM 12·NM 1) 추가**, **19곳 보류**했다. Google 지도 좌표는 가져오지 않고 주소는 공개 출처, 좌표는 정확한 BAN 번지로 확인했다.
- 예: Patrick Soutiran의 RM을 이름이 비슷한 A. Soutiran에 적용하지 않았다. Champagne Barons de Rothschild는 지도에서 본사만 확인되어 셀러로 넣지 않았다. Alain Mercier는 공식 셀러 안내의 Route du Champagne 14번을 BAN에서 확인해 등록했다.
- [누적 Google 지도 검토](champagne-rvf-google-maps-followup-2026-11-11.csv) 82곳(추가 38·보류 44), RVF 전체 [표시](champagne-rvf-registration-audit-2026-11-11.csv) 111곳, [미표시](champagne-rvf-registration-unverified-2026-11-11.csv) 424곳(재검색 후 보류 44·미검색 380). 다음 대상은 미표시 목록에서 `google_maps_review=not_searched`의 첫 행이다. 운영 미배포.

### Google 지도 순차 대조 4차 (2026-11-11, 로컬)

- Bernard Tornay부터 Delbeck까지 64곳을 Google 지도에서 생산자별로 검색했다. 등록 유형·실제 셀러·BAN 번지가 모두 확인된 **12곳(RM 11·NM 1)을 추가**했고 **52곳은 개별 사유와 함께 보류**했다. Google 지도 좌표는 가져오지 않았다.
- 예: Boizel은 관광청이 NM과 양조·숙성 시설 방문을 함께 명시해 추가했다. Besserat de Bellefon은 지도 장소가 본사·시음 공간으로 확인되어 현행 생산 셀러로 쓰지 않았다. Brémont et Fils는 이미 핀이 있는 Bernard Bremont와 같은 장소가 검색되어 중복 핀을 만들지 않았다.
- [누적 검색 기록](champagne-rvf-google-maps-followup-2026-11-11.csv) 146곳(추가 50·보류 96), RVF [표시](champagne-rvf-registration-audit-2026-11-11.csv) 123곳, [미표시](champagne-rvf-registration-unverified-2026-11-11.csv) 412곳(검색 후 보류 96·미검색 316). 운영 미배포.

### Google 지도 순차 대조 5차 (2026-11-11, 로컬)

- Delong Marlène부터 Eric Isselée까지 다음 32곳을 개별 검색했다. 등록 유형과 실제 셀러 위치를 확인한 **10곳(RM 9·NM 1)을 추가**했고 **22곳은 보류**했다. 예: Les Riceys의 Didier Goussard(RM)를 Avirey-Lingey의 별도 네고시앙과 구분했다. Dosnon은 지도 위치를 확인했지만 유형 자료가 엇갈려 미표시 상태를 유지했다.
- 이번 순차 작업 총 96곳(추가 22·보류 74). [누적 검색 기록](champagne-rvf-google-maps-followup-2026-11-11.csv)은 178곳, RVF [표시](champagne-rvf-registration-audit-2026-11-11.csv)는 133곳, [미표시](champagne-rvf-registration-unverified-2026-11-11.csv)는 402곳이다. 미검색은 284곳이며, 다음 대상은 Eric Léveque다. 운영 미배포.

### Google 지도 순차 대조 6차 (로컬)

- Eric Léveque부터 Huré Frères까지 64곳 개별 검색. 등록 유형과 셀러 번지, BAN 좌표가 일치한 17곳(RM 13·NM 4)만 추가하고 47곳은 사유를 남겼다.
- 이 단계까지 누적 검색 242곳, RVF 표시 150곳, 미표시 385곳(검토 후 보류 165곳·미검색 220곳). 운영 미배포.

### Google 지도 순차 대조 7차 (로컬)

- J. Charpentier부터 Leclere-Pointillart까지 64곳 개별 검색. 12곳(RM 11·NM 1) 추가, 52곳 사유 기록. 추가 핀에는 Écueil의 Lacourte-Guillemart와 Leclère-Pointillart가 포함된다.
- 이 단계까지 누적 검색 306곳, RVF 표시 162곳, 미표시 373곳(검토 후 보류 217곳·미검색 156곳). 운영 미배포.

### Google 지도 순차 대조 8차 (검색 2026-11-11, 근거 대조 2026-11-12, 로컬)

- Legouge-Copin부터 Yvon Mouzon-Leclère까지 남은 156곳을 개별 검색했다. RM·NM과 실제 셀러 번지를 출처 및 BAN으로 교차 확인한 45곳(RM 42·NM 3)만 추가했고, 나머지 111곳에는 개별 미표시 사유를 남겼다.
- 380곳 순차 확인 구간 합계: 96곳 추가(RM 86·NM 10), 284곳 검토 후 미표시.
- RVF 537개 페이지에서 중복을 제거한 535곳: 207곳 표시(RM 165·NM 42), 328곳 검토 후 미표시, **미검색 0곳**. 이전에 확인된 73곳을 제외한 462곳의 순차 검색 기록이 있으며, RVF 외 기존 4곳을 포함한 샹파뉴 핀은 211개다.
- 지도 검색 결과는 후보 확인에만 사용했다. 공개 핀 좌표는 프랑스 BAN 번지 기준이다. 유사 상호, 본사·판매점, 별도 셀러로 확인할 수 없는 공유 주소, 유형이 충돌하는 곳은 지도에 올리지 않았다. 운영 미배포.

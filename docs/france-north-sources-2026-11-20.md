# 프랑스 신규 산지 — 알자스·보졸레·루아르·쥐라

2026-11-20 확인. [산지 카탈로그](../internal/aoc/france_catalog_north.json)는 지도에 쓸 명칭과 INAO 원본의 `id_denom`을 연결한다. [INAO 필지 공개 자료](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)의 2026-11-09판(프랑스 Licence Ouverte)을 기준으로 삼았다. 법정 도면은 [INAO 도면 포털](https://inao.gouv.fr/portail-plans-delimitation)에서 따로 확인해야 한다. 공개 벡터는 AOC 대상 필지의 참고 경계이지, 실제 식재·생산자 소유·품질 서열을 나타내지 않는다.

## 범위와 분류

| 산지 | 카탈로그 | 도형 근거 | 범위·한계 |
| --- | ---: | ---: | --- |
| 알자스 | 66개 | 66개 명칭, 원본 335행 | [CIVA Grand Cru](https://www.vinsalsace.com/fr/grands-crus/) 51개는 각자 독립 AOC다. [Alsace](https://www.vinsalsace.com/fr/gouts-et-couleurs/aoc/aoc-alsace/)와 지리 명칭 13개, [Crémant d’Alsace](https://www.vinsalsace.com/fr/gouts-et-couleurs/aoc/aoc-cremant-dalsace/)를 분리한다. Alsace의 일반 리외디는 이번 수집 범위 밖이다. |
| 보졸레 | 12개 | 12개 명칭, 원본 157행 | [Inter Beaujolais의 12개 표시 단위](https://www.beaujolais.com/decouvrir/nos-12-appellations/)를 수록. 10개 크뤼와 Beaujolais는 독립 AOC, Beaujolais Villages는 [2026 Beaujolais 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-587d5ea5-ef21-44d1-ad87-80a5851ec807/telechargement)의 지리 표기로 분리한다. 일반 코뮌 지명과 [1er Cru 추진 후보](https://www.beaujolais.com/2024/07/24/de-futurs-premiers-crus-en-beaujolais/)는 등급·도형으로 수록하지 않았다. |
| 루아르 | 37개 | 32개 명칭, 원본 748행 | [BIVC 공식 안내](https://www.vins-centre-loire.com/fr/qui-sommes-nous/)의 상트르 루아르 8개 AOC와 [InterLoire 안내](https://www.vinsdeloire.fr/sites/interloire/files/2026-04/gs-gi-0203-livret-pro-210x210-fr-2025_bd-1-compressed.pdf)의 투렌·앙주–소뮈르·낭테 일부. 루아르 전체 판본이 아니다. |
| 쥐라 | 7개 | 7개 명칭, 원본 336행 | [CIVJ 지도](https://www.jura-vins.com/medias/nos-vins/1-appellations/1-carte-appellations/VDJ-Carte-aoc.pdf)의 Arbois·Château-Chalon·L’Étoile·Côtes du Jura, 제품 분류인 Crémant du Jura·Macvin du Jura, Arbois 안의 Pupillin 지리 명칭. Vin Jaune은 와인 스타일이며 별도 지도 등급이 아니다. 증류주 Marc du Jura는 제외했다. [2026 Château-Chalon 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-80d3d5a7-3798-4166-b191-9373c5690bbb/telechargement) 참조. |

- 루아르의 `Pouilly-Fumé`와 `Pouilly-sur-Loire`는 독립 AOC다. 발음이나 생산지 유사성만으로 `Pouilly-Fuissé`(마코네)와 연결하지 않는다.
- `id_denom=224`를 공유하지만 `Saumur`와 `Saumur (mousseux)`는 원본 명칭이 다르다. [InterLoire 전문 안내서](https://www.vinsdeloire.fr/sites/interloire/files/2025-11/guide-appellations-2024-bd_compressed.pdf)는 스파클링 구역이 서쪽으로 더 넓다고 설명한다. 카탈로그는 `denom=Saumur` 66행만 연결해 스파클링 전용 2행을 섞지 않았다.
- **경계 없는 공식 명칭 5개:** Saumur Puy-Notre-Dame, Muscadet Sèvre et Maine의 Château-Thébaud·Goulaine·Monnières–Saint-Fiacre·Mouzillon–Tillières. 승인·제품 명칭과 [별도로 진행 중인 경계 개정](https://www.inao.gouv.fr/projets-aires-geographiques)을 구분한다. Muscadet Sèvre et Maine에서 원본 필지 도형이 있는 DGC는 Clisson, Gorges, Le Pallet 세 곳뿐이다. 추가 DGC의 경계는 코뮌 지도나 협회 설명을 보고 그리지 않았다.
- Montlouis-sur-Loire는 [10월 27일 승인 규정](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055023563)으로 갱신됐다. 10월 12일판과 11월 9일판에서 Lussault-sur-Loire·Montlouis-sur-Loire·Saint-Martin-le-Beau의 DBF 속성은 그대로지만, 3개 SHP 레코드 본문의 SHA-256은 각각 달라졌다. 최신판을 사용하되 이 비교는 법정 도면과의 일치를 증명하지 않는다.
- Quarts de Chaume는 `Grand Cru` 표기를 사용할 수 있는 원산지이며, Coteaux du Layon Premier Cru Chaume는 별도 DGC다. [INAO Quarts de Chaume](https://www.inao.gouv.fr/node/6384/printable/print) 참조.
- 쥐라의 광역 Côtes du Jura·Crémant du Jura·Macvin du Jura는 원본이 모두 105행이지만 코뮌별 도형 레코드 크기 대조가 일치하지 않아 같은 도형으로 취급하지 않았다. 항목명과 법적 제품 분류를 유지한다.

## 대표 생산자와 와인 후보

RVF 등록 여부는 선정 참고(2차), 뀌베와 원산지는 생산자 공식 자료(1차)로 각각 확인했다. 아래는 콘텐츠 후보 기록이다. 이 파일에서 제품에 생산자·뀌베·셀러 좌표·소유 구획을 등록하지 않는다.

| 산지 | 생산자 · 대표 뀌베 | 연결할 지도 명칭 | 근거 |
| --- | --- | --- | --- |
| 알자스 | Domaine Zind-Humbrecht · Riesling Grand Cru Rangen de Thann Clos Saint Urbain | Alsace Grand Cru Rangen | [공식 테루아·뀌베](https://www.zindhumbrecht.fr/fr/terroirs/1-clos-saint-urbain-rangen-thann) · [RVF](https://www.larvf.com/%2Cdomaine-zind-humbrecht%2C10439%2C401036.asp) |
| 알자스 | Domaine Weinbach · Riesling Schlossberg Cuvée Sainte Catherine | Alsace Grand Cru Schlossberg | [공식 테루아·뀌베](https://www.domaineweinbach.com/fr/les-terroirs/grand-cru-schlossberg) · [RVF](https://www.larvf.com/%2Cdomaine-weinbach-colette-faller-et-ses-filles%2C10439%2C401030.asp) |
| 보졸레 | Château Thivin · Les Griottes de Brulhié | Côte de Brouilly | [공식 뀌베](https://www.chateau-thivin.com/vin/cote-brouilly-griottes-brulhie-7.php) · [RVF](https://www.larvf.com/%2Cchateau-thivin%2C10454%2C400481.asp) |
| 보졸레 | Château du Moulin-à-Vent · Champ de Cour | Moulin-à-Vent | [공식 뀌베 목록](https://www.chateaudumoulinavent.com/en/our-wines/) · [RVF](https://www.larvf.com/%2Cchateau-du-moulin-a-vent%2C10458%2C402808.asp). 와인에 쓰는 리외디 이름이며 확정 1er Cru가 아니다. |
| 루아르 | Domaine Huet · Le Mont Sec | Vouvray | [공식 밭·드라이 와인 설명](https://www.domainehuet.com/) · [RVF](https://www.larvf.com/%2Cdomaine-huet%2C10796%2C400810.asp) |
| 루아르 | Domaine de la Pépière · Clisson | Muscadet Sèvre et Maine Clisson | [공식 기술자료](https://www.domainedelapepiere.com/wp-content/uploads/2023/10/Technical-details-Clisson.pdf) · [RVF](https://www.larvf.com/%2Cdomaine-de-la-pepiere%2C10765%2C407343.asp) |
| 쥐라 | Domaine Berthet-Bondet · Château-Chalon 2018 | Château-Chalon | [공식 뀌베](https://berthet-bondet.com/vins/blancs-sous-voile/chateau-chalon/) · [RVF](https://www.larvf.com/%2Cdomaine-berthet-bondet%2C10649%2C400573.asp) |
| 쥐라 | Domaine Rolet · Arbois Trousseau | Arbois | [공식 뀌베](https://domaine-rolet.com/products/arbois-trousseau-75cl) · [RVF](https://www.larvf.com/%2Cdomaine-rolet-pere-et-fils%2C10648%2C401001.asp). 열람 시 공식 판매 페이지 품절, 현재 재고를 보장하지 않는다. |

## 검증과 미검증

- DBF `type_prod=Vins`, `signe=AOC`, `id_denom`을 SHX의 같은 행과 대조했다. **122개 명칭 중 117개**는 비어 있지 않은 도형 색인 **1,576행**, 나머지 5개는 공식 명칭만 확인했다. 목록 중복이나 서로 다른 라벨의 도형을 임의 병합하지 않았다.
- 11월 9일 SHP 실체 1,576행을 PyShp로 읽고 Shapely에서 검사했다. 9행에 변환·위상 이슈가 있었다. 외곽 링 밖 구멍 2행(0 기반 원본 행 4106·4332), 중첩 외곽 4행(672·8228·8311·8978), 퇴화 링 샘플링 변환 예외 3행(4397·11300·11307). 알자스·보졸레·루아르 각 3행, 쥐라 0행이다. PyShp의 링 해석 기준 결과이며 프로덕션 타일의 위상 판정이 아니다. 문제 데이터의 원본을 임의로 바꾸거나 누락을 숨기지 않았다.
- 화면 실제 렌더링, 확대별 겹치는 광역 AOC 선택 동작, 법정 최신성·식재·소유·권역의 완전성, DEM·지질, 생산자 셀러 좌표·전체 뀌베는 별도 검증이다.

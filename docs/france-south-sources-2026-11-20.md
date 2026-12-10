# 프랑스 남부·동부 신규 산지 — 1차 자료 대장

2026-12-10에 랑그도크 명칭 12개와 Languedoc-Roussillon 분지 선을 추가했다. 그 수록과 출처는 [분지·AOC 12개](languedoc-roussillon-basin-2026-12-10.md)를 본다. 아래 숫자는 2026-11-20 조사 당시의 기록이다.

확인일 2026-11-20. [카탈로그](../internal/aoc/france_catalog_south.json)에 6개 권역의 **42개 명칭**을 넣었다. 38개는 INAO 공개 벡터와 연결되며, 4개는 승인 규정에 명칭이 있지만 공개 벡터가 없어 경계 없이 기록했다. 전수 지원이나 법적 자격 판정이 아니다.

## 원본과 수록 범위

- [INAO 필지 공개 벡터](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao), `2026-11-09-delim-parcellaire-aoc-shp.zip`, Licence Ouverte. DBF의 `type_prod=Vins`, `id_denom`, `type_denom` 및 필요 시 `denom`을 맞췄다. `id_aire`나 코뮌명으로 조인하지 않는다. DBF/SHX 레코드 수는 각각 11,764개다. 38개 명칭에 대응하는 1,405개 SHP 레코드 전부에서 SHX 길이 일치, 비어 있지 않은 Polygon 유형, 양의 bbox 크기를 확인했다. 실제 식재·소유권을 검증한 것은 아니다.
- 공개 벡터의 필지 단위는 생산 가능 구역의 **참고 경계**다. 법적 확인은 [INAO 공식 도면 포털](https://inao.gouv.fr/portail-plans-delimitation) 및 해당 시청·INAO 승인 도면을 따른다. 코뮌 행정면이나 생산자 주소를 누락된 경계로 대신하지 않았다.

| 권역 | 수록 (벡터 색인 / 경계 없음) | 범위와 출처 |
| --- | --- | --- |
| 랑그도크 | 4 / 0 | Languedoc, Pic Saint-Loup, Terrasses du Larzac, Montpeyroux. 광역 AOC ID 1309는 정확한 `denom=Languedoc` 공개 레코드 475행만 사용한다. 같은 ID의 `Languedoc (Blanc)` 2행과 `Languedoc (Rouge et Rosé)` 1행을 독립 명칭·색상별 자격 지도로 만들지 않았다. [광역 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-ec0fa131-4766-401d-9f09-aa0f942d6504) · [CIVL](https://languedoc-wines.com/) |
| 루시용 | 6 / 0 | Côtes du Roussillon, Côtes du Roussillon Villages, Collioure, Banyuls, Banyuls Grand Cru, Maury. 앞의 두 광역/빌라주 명칭의 별도 지리 세부 명칭들과 Rivesaltes 등은 이 배치 범위 밖이다. **Collioure·Banyuls·Banyuls Grand Cru는 세 개의 별도 AOC이나, 11월 공개판에서 4개 코뮌 모두 SHP 폴리곤 본문이 동일**하다. 별개 지리 구획이나 밭 등급으로 칠하지 않는다. Maury Sec(드라이 레드)과 Maury Doux(주정 강화)는 한 명칭과 ID 1396을 공유하므로 경계는 한 번, 와인 스타일은 각각 연결한다. [CIVR 명칭 목록](https://www.roussillon.wine/vins-et-terroirs/nos-aoc-et-igp/) · [INAO Maury](https://www.inao.gouv.fr/en/node/2589) |
| 프로방스 | 6 / 4 | Bandol과 CIVP의 Côtes de Provence, Coteaux d’Aix-en-Provence, Coteaux Varois en Provence, Côtes de Provence의 두 DGC(Cru Sainte-Victoire·La Londe)는 벡터 색인 확인. Cassis 및 DGC Fréjus·Pierrefeu·Notre-Dame des Anges는 공개판에서 누락되어 문헌으로만 등록. 1702 원본에는 옛 표기 Sainte-Victoire지만, 2026-04-27 승인 규정의 **Cru Sainte-Victoire**를 표시한다. 이 이름은 별도의 AOC나 개별 밭 등급이 아니다. 1839(La Londe)는 `insee`가 빈 4행 모두 SHX에 존재하므로 이 코드 결측만으로 제외하지 않는다. [CIVP 지도](https://www.vinsdeprovence.com/les-appellations/carte-des-appellations) · [Côtes de Provence 승인 규정](https://info.agriculture.gouv.fr/boagri/document_administratif-87705d16-5cc6-4a06-b9a6-0d72813a3371/telechargement) · [Bandol 2026 승인](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000054683427) |
| 남서부 | 4 / 0 | Cahors, Madiran, Pacherenc du Vic-Bilh, Jurançon. Madiran과 Pacherenc은 별도 AOC이며 같은 코뮌에서 생산되는 두 와인의 원산지 명칭을 합치지 않는다. 둘의 공개 코뮌 코드 36개가 같지만, SHP 본문은 28곳 일치, GEOS의 공간 동등성 비교는 29곳 일치·7곳 불일치다. [IVSO 지도](https://www.vignobles-sudouest.fr/carte-interactive/) · [INAO Pacherenc](https://www.inao.gouv.fr/node/9138) |
| 사부아 | 9 / 0 | Vin de Savoie, Roussette de Savoie, Seyssel 및 Vin de Savoie의 Apremont·Chignin-Bergeron, Roussette의 Frangy·Marestel·Monterminod·Monthoux. Roussette 생산 자격을 모든 Vin de Savoie 구역으로 확대하지 않는다. Vin de Savoie의 다른 DGC, Bugey, 생산자 전수 명부는 범위 밖이다. [CIVS 분류](https://vindesavoie.fr/en/geographical-designations) · [INAO Roussette de Savoie DGC](https://www.inao.gouv.fr/produit/roussette-de-savoie-monthoux-16757) |
| 코르시카 | 9 / 0 | Patrimonio·Ajaccio·Vin de Corse·Muscat du Cap Corse와 Vin de Corse의 5개 DGC(Calvi·Coteaux du Cap Corse·Figari·Porto-Vecchio·Sartène). CIV의 ‘9 AOP’ 소개는 지도상 아홉 개 단위를 설명하는 표현이다. 데이터에는 5개를 독립 AOC로 올리지 않고 Vin de Corse의 보완 지리 명칭으로 분류한다. [CIV Corse 지도·분류](https://www.vinsdecorse.com/en/naturally-singular/aop-igp-and-vsig) · [INAO Vin de Corse 규정](https://inao.gouv.fr/produit/vin-de-corse-ou-corse-figari-blanc-16064) |

### 보류·규정 변경

- **Montpeyroux:** 2026-08-11 프랑스 승인, 08-16부터 경과적 국내 보호. [관보 제1·3조](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000054683406)는 EU 등록 신청을 위한 승인과 국내 보호를 구분한다. EU 별도 등록 완료는 이 조사에서 확인되지 않았다. 2026-11-09 공개판 ID `2951`의 Arboras·Lagamas·Montpeyroux·Saint-Jean-de-Fos 4행을 확인했다. [생산자 조합](https://www.vins-montpeyroux.com/le-sacre-du-cru-montpeyroux/) 설명상 독립 표기의 첫 빈티지는 2026년, 예정 출시는 2027년 10월이다. 과거 **Languedoc Montpeyroux** 보틀을 새 AOC로 소급 연결하지 않는다.
- **Cassis:** [2025 승인 관보](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053043303)와 [2026 EU 개정 공고](https://eur-lex.europa.eu/eli/C/2026/2476/oj)로 등록 명칭 확인. 공식 규정에 Cassis 코뮌의 승인 필지가 있지만 공개 벡터의 검색 결과 0건이다. [INAO 도면 포털](https://inao.gouv.fr/portail-plans-delimitation)에서 지리 구역 도면(`AOC_1379_CASSIS_RGEO_TA.pdf`)만 확인했고, 이 도면이나 코뮌 행정면을 필지 경계로 쓰지 않는다.
- **원본 위상 확인 대상 16행:** PyShp 3.1.9에서 링 재구성 실패 10행, 나머지에서 Shapely 2.2.0 / GEOS 3.14.1 위상 오류 6행(중첩 외곽선 4행, 외곽선 밖 내부 링 2행)을 찾았다. 아래는 0 기반 SHP 순번이다. 이 검사로 실제 타일에서 같은 문제가 재현된다고 단정할 수 없다. 산지 전체를 누락시키거나 법적 경계를 자동 수정하지 않고 타일 결과와 공식 도면을 대조할 대상으로 남긴다.
  - Bandol: 7966, 7967, 7970.
  - Coteaux d’Aix-en-Provence: 8003, 8005.
  - Côtes de Provence: 8083, 8110, 8124, 8141. Cru Sainte-Victoire: 8153, 8154. La Londe: 8155.
  - Languedoc: 9396, 9514, 9535, 9648.
- **후속 지리 검증:** 빌드 타일의 겹침·면적·화면 흐름은 별도 확인해야 한다. 프로방스 경계 없는 4건은 INAO 공식 필지 도면의 최신 효력과 재사용 조건을 확인하기 전까지 면 표시를 보류한다.

## 대표 생산자·뀌베 확인 예시

생산자·협회 1차 자료에서 라벨의 원산지 또는 뀌베를 확인한 예시다. 제품 카탈로그로는 아직 넣지 않았으며, 좌표·소유 필지·전 카탈로그·재고를 확인했다는 뜻이 아니다. 차후 등록 전 RVF 공개 명부와 기존 ID를 대조한다. 빈티지는 인용 근거가 확인한 경우에만 적었다.

| 원산지 | 생산자와 뀌베 | 근거와 적용 범위 |
| --- | --- | --- |
| Languedoc | Mas Cal Demoura — Qu’es Aquo | [생산자 와인 목록](https://www.caldemoura.com/les-vins): Languedoc 로제. |
| Pic Saint-Loup | Château Lancyre — Grande Cuvée | [생산자 와인 목록](https://www.chateaulancyre-laboutique.com/la-boutique-chateau-lancyre): Pic Saint-Loup 레드. [상세](https://www.chateaulancyre-laboutique.com/product-page/grande-cuv%C3%A9e)의 숙성 기간은 프랑스어·영어가 달라 수록 보류. |
| Terrasses du Larzac | Mas Cal Demoura — Les Combariolles | [생산자 와인 목록](https://www.caldemoura.com/les-vins): 같은 리외디에서 나와도 화이트 **Paroles de Pierres**는 Saint-Guilhem-le-Désert로 별도 표기된다. |
| 구 Languedoc Montpeyroux | Domaine d’Aupilhac — Cuvée Aupilhac Rouge | [생산자 와인 목록](https://www.aupilhac.net/domaine-aupilhac-vins-rouges/): 구 DGC 라벨만 확인. 새 Montpeyroux 상품으로 미등록. |
| Collioure | Domaine de la Rectorie — L’Oriental | [생산자 와인 목록](https://www.rectorie.com/les-vins/): Collioure Rouge, 주정 강화하지 않음. |
| Banyuls | Domaine de la Rectorie — Léon Parcé Rimage | [생산자 와인 목록](https://www.rectorie.com/les-vins/): Banyuls, 주정 강화. Banyuls Grand Cru와 별개. |
| Banyuls Grand Cru | Terres des Templiers — La Serra | [생산자 상품 목록](https://terresdestempliers.com/collections/banyuls-et-banyuls-grand-cru): AOP Banyuls Grand Cru. |
| Maury | Mas Amiel — Vers le Nord 2021 / Vintage Rouge 2023 | [Vers le Nord](https://www.masamiel.fr/products/vers-le-nord-2021)는 Maury Sec, [Vintage Rouge](https://www.masamiel.fr/products/vintage-rouge-2023)는 주정 강화 Maury. |
| Côtes de Provence | Caves d’Esclans — Whispering Angel 2023 | [생산자 기술자료·라벨](https://www.esclans.com/wp-content/uploads/2025/06/sheet-wa-2023.pdf): Côtes de Provence Rosé. 특정 DGC·자가 소유 밭으로 연결하지 않음. |
| Bandol | Domaine Tempier — Lulu & Lucien Rouge | [생산자 뀌베](https://www.domainetempier.com/vins-tempier/cuvee-classique-tempier/): Domaine Tempier의 블렌드 레드. |
| Cassis | Clos Sainte Magdeleine — Vin blanc de Cassis | [생산자](https://www.clossaintemagdeleine.fr/): 도멘 화이트와 산지 명칭 확인, 공개 필지 경계와 별개. |
| Cahors | Château du Cèdre — Le Cèdre Rouge | [생산자 기술자료](https://www.chateauducedre.com/cuvee/le-cedre): AOC Cahors, Malbec. 이름이 같은 화이트에는 이 AOC를 붙이지 않는다. |
| Madiran / Pacherenc du Vic-Bilh | Château Montus — Montus Rouge / Montus Blanc Sec | [생산자 Red](https://www.brumont.fr/fr/vin/15/montus-rouge)는 Madiran, [생산자 Blanc Sec](https://www.brumont.fr/fr/vin/16/montus-blanc-sec)는 Pacherenc du Vic-Bilh. |
| Jurançon | Domaine Cauhapé — Chant des Vignes 2022 / Ballet d’Octobre 2024 | [Chant des Vignes](https://www.jurancon-cauhape.com/les-vins/chant-des-vignes)는 드라이, [Ballet d’Octobre](https://www.jurancon-cauhape.com/les-vins/ballet-d-octobre)는 모엘뢰. |
| Vin de Savoie Chignin-Bergeron | André et Michel Quénard — Les Terrasses 2025 | [생산자 상품 페이지](https://www.am-quenard.fr/produit/chignin-bergeron-les-terrasses/): Chignin-Bergeron. |
| Seyssel | Maison Mollex — La Tacconnière | [생산자 상품 페이지](https://www.maison-mollex.com/Seyssel-AOC/1-LA-TACCONNIERE.html): Altesse로 만든 비발포 화이트. |
| Patrimonio | Domaine Orenga de Gaffory — Cuvée des Gouverneurs Rouge | [생산자 뀌베](https://www.orengadegaffory.com/fr/element/cuvee-des-gouverneurs): Patrimonio Rouge. |
| Ajaccio | Clos d’Alzeto — L’Alzeto Blanc Prestige | [CIV Corse 생산자 카탈로그](https://www.vinsdecorse.com/fr/domainDetail/105) 및 [생산자](https://www.closdalzeto.com/les-cuvees-clos-d-alzeto-vignoble-sari-d-orcino-5.html): Ajaccio 생산자와 뀌베를 확인. |

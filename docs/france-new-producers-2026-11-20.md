# 신규 프랑스 산지 대표 생산자·뀌베

2026-11-20 확인. [북부 조사](france-north-sources-2026-11-20.md)와 [남부·동부 조사](france-south-sources-2026-11-20.md)의 후보를 제품의 `content/producers.json`에 연결했다. **10개 산지의 23개 생산자 · 28개 뀌베 · 26개 지도 명칭**이다. 생산자 22곳은 새 항목이고, 기존 샤토 1곳은 아래 근거로 소속을 정정했다. 전체 생산자·전 상품·현재 재고 목록이 아니다.

- 북부에서는 조사 대장의 RVF 공개 명부 수록을 우선했다. 후속 후보는 [Château Lancyre](https://www.larvf.com/chateau-lancyre%2C10665%2C402275.asp), [Domaine de la Rectorie](https://www.larvf.com/%2Cdomaine-de-la-rectorie%2C10821%2C400660.asp), [Domaine André et Michel Quénard](https://www.larvf.com/%2Cdomaine-andre-et-michel-quenard%2C10840%2C400543.asp), [남서부·루시용 생산자 보도](https://www.larvf.com/15-vins-coups-de-coeur-d-alexis-goujard-a-acheter-aux-journees-du-vin%2C4943124.asp), [코르시카 생산자 보도](https://www.larvf.com/%2Cdegustations-des-vins-de-corse%2C2001229.htm)도 대조했다. RVF는 선정용 2차 자료이며 제품의 와인 출처는 아래 생산자·산지 협회 자료다. 명부 전수 대조를 뜻하지 않는다.
- 원산지는 라벨·생산자 기술자료에 맞춰 `fr:<지도 명칭 ID>`로만 연결했다. 클로·리외디 이름을 소유 위치나 작은 밭 경계로 옮기지 않았다. 새 22곳에는 좌표가 없고, 지도 핀으로 표시하지 않는다. 고유명사는 원문을 사용했다.
- `chateau-du-moulin-a-vent`는 기존 [BIVB 수록 기록](burgundy-directory-2026-11-07.json)의 도메인과 [생산자 공식 고지](https://www.chateaudumoulinavent.com/mentions-legales/)의 상호·4 rue des Thorins 71570 Romanèche-Thorins 주소가 동일하다. [생산자 공식 산지 설명](https://www.chateaudumoulinavent.com/en/moulin-a-vent-2/)의 보졸레 Moulin-à-Vent 소속을 따라 `burgundy`에서 `beaujolais`로 정정했다. 기존 와인·estate 연결은 없었다. 항목 ID·원 표시명·주소·좌표·기존 출처를 보존했고, 기존 기록을 별도 생산자로 복제하지 않았다. 뀌베 등록 뒤 더는 맞지 않는 ‘개별 와인 카탈로그 미등록’ 프로필 문구만 제거했다. Champ de Cour는 이 와인의 리외디 이름이지 확정 1er Cru가 아니다.

| 산지 | 생산자 · 뀌베 | 원산지 | 공식 확인 자료 |
| --- | --- | --- | --- |
| 알자스 | Domaine Zind-Humbrecht · Riesling Grand Cru Rangen de Thann Clos Saint Urbain | Alsace Grand Cru Rangen | [원문](https://www.zindhumbrecht.fr/fr/nos-vins-d-alsace-en-bio-dynamie/928-riesling-grand-cru-rangen-de-thann-clos-saint-urbain-2024.html) |
| 알자스 | Domaine Weinbach · Riesling Schlossberg Cuvée Sainte Catherine | Alsace Grand Cru Schlossberg | [원문](https://www.domaineweinbach.com/fr/les-terroirs/grand-cru-schlossberg) |
| 보졸레 | Château Thivin · Les Griottes de Brulhié | Côte de Brouilly | [원문](https://www.chateau-thivin.com/vin/cote-brouilly-griottes-brulhie-7.php) |
| 루아르 | Domaine Huet · Le Mont Sec | Vouvray | [원문](https://www.domainehuet.com/) |
| 루아르 | Domaine de la Pépière · Clisson | Muscadet Sèvre et Maine Clisson | [원문](https://www.domainedelapepiere.com/clisson/?lang=en) |
| 쥐라 | Domaine Berthet-Bondet · Château-Chalon | Château-Chalon | [원문](https://berthet-bondet.com/vins/blancs-sous-voile/chateau-chalon/) |
| 쥐라 | Domaine Rolet · Arbois Trousseau | Arbois | [원문](https://domaine-rolet.com/products/arbois-trousseau-75cl) |
| 랑그도크 | Mas Cal Demoura · Qu’es Aquo | Languedoc | [원문](https://www.caldemoura.com/les-vins) |
| 랑그도크 | Mas Cal Demoura · Les Combariolles | Terrasses du Larzac | [원문](https://www.caldemoura.com/les-vins) |
| 랑그도크 | Château Lancyre · Grande Cuvée | Pic Saint-Loup | [원문](https://www.chateaulancyre-laboutique.com/product-page/grande-cuv%C3%A9e) |
| 루시용 | Domaine de la Rectorie · L’Oriental | Collioure | [원문](https://www.rectorie.com/les-vins/collioure-rouge-oriental/) |
| 루시용 | Domaine de la Rectorie · Léon Parcé Rimage | Banyuls | [원문](https://www.rectorie.com/les-vins/banyuls-leon-parce/) |
| 루시용 | Terres des Templiers · La Serra | Banyuls Grand Cru | [원문](https://terresdestempliers.com/en/products/aop-banyuls-grand-cru-la-serra-x6) |
| 루시용 | Mas Amiel · Vers le Nord | Maury | [원문](https://www.masamiel.fr/products/vers-le-nord-2021) |
| 루시용 | Mas Amiel · Vintage Rouge | Maury | [원문](https://www.masamiel.fr/products/vintage-rouge-2023) |
| 프로방스 | Caves d’Esclans · Whispering Angel | Côtes de Provence | [원문](https://www.esclans.com/en-de/our-wines/whispering-angel) |
| 프로방스 | Domaine Tempier · Lulu & Lucien Rouge | Bandol | [원문](https://www.domainetempier.com/vins-tempier/cuvee-classique-tempier/) |
| 프로방스 | Clos Sainte Magdeleine · Vin blanc de Cassis | Cassis | [원문](https://www.clossaintemagdeleine.fr/) |
| 남서부 | Château du Cèdre · Le Cèdre Rouge | Cahors | [원문](https://www.chateauducedre.com/cuvee/le-cedre) |
| 남서부 | Château Montus · Montus Rouge | Madiran | [원문](https://www.brumont.fr/fr/NosVins) |
| 남서부 | Château Montus · Montus Blanc Sec | Pacherenc du Vic-Bilh | [원문](https://www.brumont.fr/fr/NosVins) |
| 남서부 | Domaine Cauhapé · Chant des Vignes | Jurançon | [원문](https://www.jurancon-cauhape.com/les-vins/chant-des-vignes) |
| 남서부 | Domaine Cauhapé · Ballet d’Octobre | Jurançon | [원문](https://www.jurancon-cauhape.com/les-vins/ballet-d-octobre) |
| 사부아 | Domaine André et Michel Quénard · Chignin Bergeron Les Terrasses | Vin de Savoie Chignin-Bergeron | [원문](https://www.am-quenard.fr/produit/chignin-bergeron-les-terrasses/) |
| 사부아 | Maison Mollex · La Tacconnière | Seyssel | [원문](https://www.maison-mollex.com/Seyssel-AOC/1-LA-TACCONNIERE.html) |
| 코르시카 | Domaine Orenga de Gaffory · Cuvée des Gouverneurs Rouge | Patrimonio | [원문](https://www.orengadegaffory.com/fr/element/cuvee-des-gouverneurs) |
| 코르시카 | Clos d’Alzeto · L’Alzeto Blanc Prestige | Ajaccio | [원문](https://www.vinsdecorse.com/fr/domainDetail/105) |
| 보졸레 | Château du Moulin-à-Vent · Champ de Cour | Moulin-à-Vent | [원문](https://www.chateaudumoulinavent.com/en/our-wines/) |

## 보류와 제한

- 새 **Montpeyroux** 원산지로 검증된 상품은 아직 등록하지 않았다. 이전 Languedoc Montpeyroux 라벨의 와인을 새 AOC로 소급 연결하지 않는다.
- **Cassis**는 공식 원산지와 와인은 확인했지만 공개 필지 벡터가 없다. 와인은 상세에서 확인할 수 있으며 `bbox`와 `point`는 비어 있어야 한다.
- Maury의 Vers le Nord(드라이)와 Vintage Rouge(Vin Doux Naturel), Jurançon의 Chant des Vignes(드라이)와 Ballet d’Octobre(모엘뢰)는 각각 같은 지도 명칭을 사용하되 상품과 스타일은 별개다. 기존 `sweet` 값은 감미를 나타낼 뿐 주정 강화 분류 자체가 아니다. Banyuls와 Banyuls Grand Cru는 서로 다른 명칭으로 연결했다.
- 품종 자료가 혼재한 Montus Blanc Sec(프랑스어 개별 설명과 영어 기술자료가 다름)과 확인한 빈티지를 넘어 일반화할 수 없는 품종·비율은 비워 뒀다. 재고·판매 여부, 장기 유효한 빈티지별 블렌딩은 이 배치 범위가 아니다.
- 이전 출처의 [Pépière 기술 PDF](https://www.domainedelapepiere.com/wp-content/uploads/2023/10/Technical-details-Clisson.pdf)와 [Whispering Angel 구판 PDF](https://www.esclans.com/wp-content/uploads/2025/06/sheet-wa-2023.pdf)는 터미널에서 404여서 열리는 공식 상세 페이지로 교체했다. Rolet·Mas Amiel·Terres des Templiers·Cauhapé는 공식 웹 원문에서 상품을 확인했고, 별도 터미널 GET에는 429/403 제한이 있었다. 이용자의 방문·재고를 보장하지 않는다.

## 검증

- JSON 파싱, 새 생산자·와인의 전체 ID 중복/기존 ID 충돌, 10개 산지 수록, 모든 `fr:` 참조 존재 및 생산자 산지 일치 검사. 기존 5,093개 항목 중 위 1곳을 제외한 5,092개 보존.
- 로컬 11월 9일 산출물에서 `/api/producer/{id}` 23건, `/api/wine/{id}` 28건, `/api/wines?place=fr:…` 26곳·역방향 링크 28건을 전수 대조했다. Cassis의 `bbox`·`point` 없음과 기존 Château du Moulin-à-Vent의 주소·좌표·단일 보졸레 검색 결과를 확인했다.
- 신규 지도 파일을 두지 않은 로컬 데이터에서도 서버가 기동하고 동일 콘텐츠 연결을 제공했다. 이 경우 `/api/france`의 산지 목록은 비어 있고 원산지에는 지도 좌표·경계가 없다.

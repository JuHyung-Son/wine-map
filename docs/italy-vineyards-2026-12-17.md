# 에트나와 키안티 클라시코의 명명 밭 경계 조사

2026-12-17에 `2cce055`의 [명명 밭 목록](../content/us-vineyards.json)과 [도형](../content/us-vineyard-geography.geojson)을 대조했다. 키안티 클라시코 35곳 중 참고면이 없는 17곳과 에트나 11곳이 대상이다. 아래 생산자 자료에서 해당 밭의 경계 벡터와 재배포 허락을 함께 확인한 곳은 없다. 생산자 웹페이지·기술서·도식은 모두 이용 조건 미확인으로 사실 대조에만 썼다.

## 에트나 11곳

| 생산자와 원문 | 밭을 구별하는 근거와 한계 |
|---|---|
| Graci [Sopra il Pozzo](https://www.graci.eu/etna-rosso-doc-arcuria-sopra-il-pozzo/) | Arcurìa 안의 밭이다. [생산자의 재배지 소개](https://www.graci.eu/territorio/)에 나오는 Contrada 전체를 쓰지 않았다. |
| Tenuta delle Terre Nere [La Vigna di Don Peppino](https://www.tenutaterrenere.com/en/grand-crus-en/calderarasottana-rosso-pre/) | 생산자는 양조장 앞 약 4ha 중 두 구획을 설명한다. [기술서](https://www.tenutaterrenere.com/wp-content/uploads/2025/10/Etna-Rosso-Prephylloxera-ENG.pdf)는 Randazzo의 Calderara, 0.8ha를 명시한다. |
| Tenuta delle Terre Nere [Dagala di Bocca d’Orzo](https://www.tenutaterrenere.com/en/grand-crus-en/dagala-of-bocca-dorzo/) | [기술서](https://www.tenutaterrenere.com/wp-content/uploads/2025/10/Etna-Rosso-Bocca-dOrzo-ENG.pdf)는 Randazzo의 Bocca d’Orzo, 0.75ha를 명시한다. 두 제품 페이지 하단의 방문 문의 GPS는 서로 같아 개별 밭 좌표로 쓰지 않았다. |
| Frank Cornelissen [Chiusa Spagnolo](https://www.frankcornelissen.it/munjebel-rosso-cs-contrada-zottorinoto-chiusa-spagnolo/), [Porcaria](https://www.frankcornelissen.it/munjebel-rosso-pa-contrada-feudo-di-mezzo-porcaria/) | 각각 Zottorinoto 안의 620m 밭과 Feudo di Mezzo 안의 640m 밭이다. 지명과 고도는 필지 번호가 아니다. |
| Frank Cornelissen [Barbabecchi](https://www.frankcornelissen.it/magma-rosso-contrada-barbabecchi/), [Campo Re](https://www.frankcornelissen.it/munjebel-rosso-cr-contrada-campo-re/) | 각각 북쪽과 북동쪽을 향한 870~910m 밭, Randazzo 입구의 계곡 바닥으로 설명한다. 동명의 Contrada와 범위가 같다는 근거는 없다. |
| Benanti [Serra della Contessa](https://www.benanti.it/prodotto/serra-della-contessa/), [Rovittello](https://www.benanti.it/prodotto/rovitello-etna-rosso-riserva/) | 두 제품 모두 필지 번호는 있지만 지적 도엽 번호가 없다. 아래 지적도 조회에서 두 번호 모두 중복됐다. |
| I Custodi [Moganazzi Cantina](https://www.icustodi.it/alnus/), [Moganazzi Casa](https://www.icustodi.it/aetneus/) | Alnus와 Aetneus의 `VIGNA` 항목은 Castiglione di Sicilia에 있는 두 밭을 구별한다. 하단의 공통 주소 C.da Moganazzi만으로 두 경계를 구별할 수 없다. |

### Benanti 필지 번호 대조

[Agenzia delle Entrate와 Regione Siciliana의 SITR 지적도](https://map.sitr.regione.sicilia.it/gis/rest/services/catasto/cartografia_catastale/MapServer/4?f=pjson)에서 `COMUNE`과 `NUMERO`로 검색했다. 도형을 요청하지 않고 `FOGLIO`의 고유값을 셌다. [WMS](https://map.sitr.regione.sicilia.it/gis/services/catasto/cartografia_catastale/MapServer/WMSServer?service=WMS&version=1.3.0&request=GetCapabilities)의 `Fees`와 `AccessConstraints`가 비어 있어 이 서비스의 재배포 조건은 미확인이다.

| 기술서 | 지적도 조회 결과 |
|---|---|
| [Serra della Contessa 587](https://benanti.it/wines/BENANTI-Scheda-Tecnica-Etna-Rosso-Riserva-Serra-della-Contessa-Particella-No-587.pdf), Viagrande의 Monte Serra | [L828, 587](https://map.sitr.regione.sicilia.it/gis/rest/services/catasto/cartografia_catastale/MapServer/4/query?where=COMUNE%3D%27L828%27+AND+NUMERO%3D%27587%27&outFields=COMUNE_T,COMUNE,FOGLIO,NUMERO,SEZIONE,ALLEGATO,SVILUPPO&returnGeometry=false&f=pjson)은 4, 7, 8, 10번 도엽 모두에 있다. |
| [Rovittello 341](https://benanti.it/wines/BENANTI-Scheda-Tecnica-Etna-Rosso-Riserva-Rovittello-Particella-No-341.pdf), Castiglione di Sicilia의 Dafara Galluzzo | [C297, 341](https://map.sitr.regione.sicilia.it/gis/rest/services/catasto/cartografia_catastale/MapServer/4/query?where=COMUNE%3D%27C297%27+AND+NUMERO%3D%27341%27&outFields=COMUNE_T,COMUNE,FOGLIO,NUMERO,SEZIONE,ALLEGATO,SVILUPPO&returnGeometry=false&f=pjson)은 1, 3, 5번 등 39개 도엽에 있다. |

SITR 메타데이터에서 [vigna](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=vigna), [vigneti](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=vigneti), [viticolo](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=viticolo)는 각각 0건이었다. [시칠리아 공개 데이터 검색](https://dati.regione.sicilia.it/api/3/action/package_search?q=viticolo)은 연결 시간 초과로 결과와 라이선스를 확인하지 못했다.

## 키안티 클라시코 17곳

| 생산자와 원문 | 밭을 구별하는 근거와 한계 |
|---|---|
| Fontodi [Vigna del Sorbo](https://www.fontodi.com/Vigna-del-Sorbo.html), [Terrazze San Leolino](https://www.fontodi.com/Terrazze-San-Leolino.html) | 전자는 남서향이며 수령이 55년을 넘는다. 후자는 ha당 6,000주로 소개한다. 두 설명 모두 지적 필지를 특정하지 않는다. |
| Ricasoli [Colledilà](https://www.ricasoli.com/prodotto/colledila-2023/), [Roncicone](https://www.ricasoli.com/prodotto/roncicone-2023/), [CeniPrimo](https://www.ricasoli.com/prodotto/ceniprimo-2023/) | 2023년산 자료의 면적은 각각 7.62ha, 10.87ha, 6.35ha다. [생산자 지도](https://www.ricasoli.com/wp-content/uploads/2022/02/cartina-modificata-feb-2022-1.jpg)는 JPEG다. 면적이나 이미지로 경계를 만들지 않았다. |
| Ricasoli [Vigna Casalferro, Vigna Pecchierino, Vigna Sodacci](https://www.ricasoli.com/prodotto/casalferro-2020/) | Casalferro 2020은 세 밭의 포도를 쓴다. [판매 페이지](https://eshop.ricasoli.com/it/shop/vini/vini-rossi/casalferro-2020/)의 토양·수확일로 세 경계를 구별할 수 없다. 이 세 밭과 Colledilà는 기존 점만 유지한다. |
| Castello di Meleto [Vigna Meleto](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-meleto), [Vigna Casi](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-casi), [Vigna Trebbio](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-trebbio), [Vigna Poggiarso](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-poggiarso) | [생산자 목록](https://www.castellomeleto.it/it/il-progetto-cru)과 개별 설명에서 성과의 위치 관계, 주변 숲, 동명 와인, 경사 등을 확인했다. 도엽과 필지 번호 조합은 확인하지 못했다. |
| Castello di Meleto [Vigna San Piero](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-san-piero), [Vigna Cerreta](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-cerreta), [Vigna Parabuio](https://www.castellomeleto.it/it/vigneti-nel-chianti/vigna-parabuio) | San Piero 페이지의 HTML 제목은 Trebbio지만 본문은 San Piero와 그 안의 Camboi를 설명한다. Cerreta의 기후 설명이나 Parabuio가 Casi 안에 있다는 설명만으로 경계를 정할 수 없다. |
| Fèlsina [Pozzi, Casale](https://felsinawines.com/materia-prima/) | 1번 Pozzi는 Pagliarese의 380m 밭이다. 12번 Casale는 생산자가 Chianti **Colli Senesi**의 370m 밭으로 설명한다. Classico 안으로 한정해 동명 필지를 고르지 않았다. [도식 SVG](https://felsinawines.com/wp-content/uploads/2026/07/2-materia-prima-felsina-wine-tuscany-winery.svg)는 일부만 수신했다. |

### 토스카나의 명명 재배 구획 후보 7곳

[ARTEA](https://www.artea.toscana.it/open-data/)의 [공개 목록](https://dati.toscana.it/api/3/action/package_search?q=vigneti)에는 Creative Commons Attribution으로 표시돼 있다. 버전은 명시하지 않았다. [Vigneti2025.zip](https://dati.toscana.it/dataset/4775eb89-4a16-4687-9956-82e7b96604ab/resource/d8a8a37f-08d4-4748-b0da-6d75d6f80263/download/vigneti2025.zip)에서 HTTP Range로 `Vigneti2025.dbf` 전체를 읽었다. ZIP의 CRC32 `8bfa720f`와 풀어낸 DBF의 CRC32가 일치했다. DBF의 SHA256은 `9aebeee7766677b713661ec48b36a23e5ff51ee031c9492240512186b27ab52f`다. 이번 대조 대상은 속성표이며 도형의 위치와 품질은 검증하지 않았다.

[품종표](https://dati.toscana.it/api/3/action/datastore_search?resource_id=4e1f911f-f8e4-4530-81da-7cc60a3d5b4b&limit=1), [등재 면적](https://dati.toscana.it/api/3/action/datastore_search?resource_id=275488a4-cd71-497f-b7b3-04d45fcd9f1e&limit=1), [수확량](https://dati.toscana.it/api/3/action/datastore_search?resource_id=10accfe3-0221-4a14-8424-583120d4cbd4&limit=1)과 달리 **공간 자료의 속성표에는 `ToponimoMe`가 있다**. 74,971행 중 공백을 뺀 이름이 있는 5,267행에서 대소문자·악센트·띄어쓰기를 무시하고 밭 이름을 찾았다. 아래는 `comune`과 이름을 함께 대조한 결과다. 면적은 `Sup_mq`의 단순 합계로, 도형을 합친 실측값이 아니다.

| `comune` | `ToponimoMe` 원문 | `objectid` | 합계(m²) |
|---|---|---|---:|
| GREVE IN CHIANTI | Vigna del Sorbo (NTU) | 22800, 22837, 22875, 22876, 22877, 22878 | 87,369 |
| GREVE IN CHIANTI | Vigna terrazze di San Leolino (T) | 22814, 22815, 22816, 22817, 22818, 22819 | 53,598 |
| GAIOLE IN CHIANTI | Vigna Casi (T) | 32488, 32489, 32502, 32523 | 167,234 |
| GAIOLE IN CHIANTI | Vigna il Trebbio (T) | 32494, 32495, 32524 | 98,036 |
| GAIOLE IN CHIANTI | Vigna Poggiarso (T) | 32496, 32497, 32510, 32515, 32517, 32528 | 186,646 |
| GAIOLE IN CHIANTI | Vigna San Piero (T) | 32486, 32493, 32503, 32516 | 101,982 |
| GAIOLE IN CHIANTI | Vigna Parabuio (T) | 32509 | 27,399 |

Greve의 두 이름은 `NIdentific`과 `NIdentif_1` 값이 서로 같다. Gaiole의 다섯 이름도 별도의 한 쌍을 공유한다. 이 조합은 생산자별로 함께 소개하는 밭과 일치하지만 회사명이나 소유권을 증명하지 않는다. San Piero 안의 Camboi는 이 표에서 `Vigna Camboi (T)`로 따로 등록돼 있다. 마찬가지로 Parabuio를 Casi에 합치지 않았다. Fontodi가 설명한 Sorbo의 수령과 달리 해당 여섯 행의 `AnnoImpian`은 1973년부터 2010년까지다. 등록된 재배 구획과 특정 와인에 쓰는 포도의 범위를 구분해야 한다.

품종표의 `IdColtivazione`에 DBF의 `IdColtivaz` 값을 문자열로 넣어 품종도 대조했다. Parabuio의 `272981`은 Merlot, Trebbio의 `238574`는 Sangiovese, Ciliegiolo, Colorino, Mammolo다. 앞의 세 품종은 생산자의 Trebbio 설명에도 나온다. 반면 San Piero 네 구획은 모두 Sangiovese로, 생산자가 설명한 Vermentino 등은 이 네 구획에 나오지 않는다. Sorbo와 San Leolino에도 각각 `94013`의 Cabernet Sauvignon과 `207405`의 Canaiolo 및 Trebbiano가 있다. 두 와인의 Sangiovese 100% 표기를 재배 구획 전체에 적용할 수 없다.

Gaiole의 `Colle di La' (T)` 두 행(19695, 19696)은 76,845m²이며 식재 연도가 모두 2004년이다. Ricasoli의 Colledilà 설명은 76,200m², 1997년이어서 동일한 밭으로 확정하지 않았다. `Vigna Meleto`는 Montalcino에서도 검색된다. 다른 코무네의 동명 밭과 `casino`, `la Casina` 같은 부분 일치는 제외했다. 나머지 밭은 해당 이름·코무네로 채택할 조합을 확인하지 못했다.

## 지적 필지와 재배 구획의 구분

이탈리아 국세청의 [지적 WFS](https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/owfs01.php?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0)는 CC BY 4.0이다. [CadastralParcel 스키마](https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/owfs01.php?SERVICE=WFS&REQUEST=DescribeFeatureType&VERSION=2.0.0&TYPENAMES=CP%3ACadastralParcel)는 지적 참조번호와 행정 단위를 제공하지만 생산자별 밭 이름 필드는 없다. [토스카나 지적 WMS](https://www502.regione.toscana.it/geoscopio/servizi/wms/CATASTO.htm)도 지적 필지 표시용이다. 해당 페이지에서 재배포 조건은 확인하지 못했다.

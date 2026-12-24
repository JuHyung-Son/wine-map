# 이탈리아 전국 산지 경계 출처 (이슈 #161)

> **2026-12-23 큐레이션:** 핵심 12개 산지만 남기기로 하고 전국 파일 `italy-wine.geojson`(394개 명칭)과 `italy-subzones.geojson`(하위 구역 12곳)을 삭제했다. 전국 파일에 있던 도형 중 Vino Nobile di Montepulciano, Soave, Conegliano Valdobbiadene - Prosecco, Franciacorta만 산지별 파일로 옮겼다. 좌표는 바꾸지 않아 단순화가 주 경계 60 m, 참고 경계 200 m 그대로다. `scripts/build_italy_national.py`도 이 산지들만 만들며, 원본에서 다시 만들면 다른 산지와 같은 10 m가 된다. 같은 날 EU_PDO.gpkg 주소(figshare)가 403을 돌려줘 다시 만들지는 못했다. 아래에서 전국 자료를 다룬 내용은 삭제 전 조사 기록이다.
>
> **2026-12-24 추가 선별:** 산지 12개는 그대로 두고 이름난 산지에 딸려 있던 명칭 8개를 뺐다(29 → 21개). 볼게리의 Terratico di Bibbona, Val di Cornia, Val di Cornia Rosso, Suvereto, 몬탈치노의 Sant'Antimo, Moscadello di Montalcino, 알토 아디제의 Lago di Caldaro, Mitterberg이다. 모두 연결된 와인·생산자가 없었다. 기존 GeoJSON에서 해당 피처만 걸러냈고 남긴 도형의 좌표는 바꾸지 않았다. 지도에 없는 IGT 4개(Toscana, Colli della Toscana Centrale, Alta Valle della Greve, Terre Siciliane)는 와인 129종의 원산지 표기라 유지한다.

2026-12-23에 실제 원본으로 경계를 만들었다. 기존 바롤로·바르바레스코·키안티 클라시코·에트나 파일은 바꾸지 않는다.

## 만든 파일

| 파일 | 내용 | 크기 (gzip) | 단순화 |
|---|---|---|---|
| `montalcino.geojson` | 2개 명칭, 모두 토스카나 주 경계 | 30 KB (5 KB) | 10 m |
| `bolgheri.geojson` | 2개 명칭, 모두 토스카나 주 경계 | 10 KB (3 KB) | 10 m |
| `alto-adige.geojson` | Alto Adige DOC, 볼차노 자치도 경계 | 84 KB (22 KB) | 10 m |
| `alto-adige-uga.geojson` | UGA 86곳 | 472 KB (78 KB) | 3 m |
| `alto-adige-vigna.geojson` | Vigna(등록 포도밭) 85곳 | 175 KB (29 KB) | 0.3 m |
| `valpolicella.geojson` | 4개 명칭, 모두 EU_PDO | 107 KB (9 KB) | 10 m |
| `montepulciano.geojson` | Vino Nobile di Montepulciano, 토스카나 주 경계 | 3 KB (1 KB) | 60 m |
| `soave.geojson` | Soave, EU_PDO | 4 KB (1 KB) | 200 m |
| `conegliano-valdobbiadene.geojson` | Conegliano Valdobbiadene - Prosecco, EU_PDO | 5 KB (2 KB) | 200 m |
| `franciacorta.geojson` | Franciacorta, EU_PDO | 5 KB (2 KB) | 200 m |

단순화로 면적이 1% 넘게 달라지면 허용 오차를 반으로 줄인다. 전국 파일을 모두 60 m로 하면 4.5 MB(gzip 1.1 MB)여서 참고 경계만 200 m로 올렸다. 합계는 명칭 411개(DOCG 72, DOC 333, IGT 6)이고 공식 115, 참고 296이다.

## EU_PDO.gpkg에 들어 있는 것

[Candiago et al. 2022, Scientific Data](https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/) 본문 기준이다.

- **PDO만 있다.** 전체 1,177개, 이탈리아 408개다. IGT(PGI)는 없다. 이슈의 "IGT 폴리곤 전량"은 이 파일로 채울 수 없다.
- **정밀도는 지자체 단위다.** 마을의 일부만 생산 구역이어도 마을 전체가 칠해진다. 화면에는 `approx: true`로 표시한다.
- **2021-11-04까지의 문서만 반영한다.** 이후의 등록·개정은 없다.
- 좌표계 EPSG:3035, 결합 키 `PDOid`. 받은 파일에서 확인했다(이탈리아 408행). 논문에는 좌표계가 없고, 이 파일을 쓰는 공개 코드([open-wine-map](https://github.com/devloed-com/open-wine-map), [mpppk/wine](https://github.com/mpppk/wine/blob/HEAD/docs/geodata.md))도 같다.
- **틀린 도형이 있다.** Freisa d'Asti는 규정([제3조](https://aisitalia.it/Disciplinari/Piemonte/DOC/Freisa%20d'Asti.pdf): 아스티도의 구릉)과 달리 로에로 북쪽의 53 km²로 되어 있다. 피에몬테 자료는 1,457 km²로 규정과 맞아 그쪽을 쓴다. EU_PDO만 있는 명칭에도 비슷한 오류가 있을 수 있고 전부 대조하지는 못했다.
- 라이선스: 논문은 CC BY 4.0이고, 데이터셋 자체의 조건은 figshare 페이지가 열리지 않아 확인하지 못했다(이슈는 CC0로 적음). 더 엄격한 CC BY 4.0으로 표기한다.

## 주정부 자료

| 지역 | 내용 | 라이선스 | 상태 |
|---|---|---|---|
| Toscana | [zone_prod_vini.zip](https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip): 명칭 `zo_vin_nom_zon_*`(`NOM_ZON`), 하위 구역 `sz_vin_*` 10건(`NOM_SZO`), 등급 `CLA_ZON`. 2026년 5월판, Monte Mario 좌표계, 명칭 58건 | CC BY 4.0. ZIP의 `licenza_ccby_40.pdf`가 이용·수정을 허용한다. `leggimi.txt`는 웹지도 링크뿐이다 | 사용 |
| Piemonte | [aree_produzione_vini.zip](https://www.datigeo-piem-download.it/direct/Geoportale/RegionePiemonte/AGRICOLTURA/Aree_vini_DOC_DOCG/aree_produzione_vini.zip), [메타데이터](https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67): `denominazi`, `tipo`, EPSG:32632, 64건 | CC BY 4.0 (기존 사용). ZIP에는 라이선스 파일이 없다 | 사용 |
| Alto Adige | [DOC·IGT 구역](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:DOCAndIGTZones), [UGA](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:AdditionalGeographicalLocations), [Vigna](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:VineyardMentions). WFS. 받은 응답은 EPSG:4326, 소수 넷째 자리(약 10 m)다. 구역 25건 중 15건만 도형이 있다. 이름은 `NAME_IT`/`NAME_DE` | CC0, 레이어별 확인 | DOC·IGT·UGA·Vigna 사용 |
| Veneto | WFS `rv:c1016231_doc`, `rv:c1016271_docg`, `rv:c1016261_igt` (`denominazi`) | [포털 조건](https://www.regione.veneto.it/web/ambiente-e-territorio/condizioni-di-utilizzo-geoportale)은 주정부 지도 자료에 IODL 2.0, 타 기관 자료는 개별 메타데이터를 따른다. **이 레이어의 조건은 못 봤다** | 접속 불가(`idt2-geoserver.regione.veneto.it`), 꺼 둠 |
| Lazio | WFS `geonode:Vini_{DOC,DOCG,IGT}_Regione_Lazio` | open-wine-map은 CC BY 4.0로 적지만 원문 미확인 | 접속 불가(`geoportale.regione.lazio.it`), 꺼 둠 |
| Lombardia | ArcGIS `Aree_Pregio_Viti_Vinicolo` | [포털](https://www.geoportale.regione.lombardia.it/note-legali)은 자료마다 CC BY 4.0 또는 **CC BY-NC-ND 4.0**. 어느 쪽인지 미확인. 후자면 상업 서비스에 쓸 수 없다 | 제외 |
| Umbria | dati.regione.umbria.it의 명칭별 shapefile 19건, `.prj` 없음 | CC BY 4.0로 알려졌으나 원문 미확인 | 제외 |
| 그 밖 | open-wine-map의 2026-05 조사: Friuli, Sicilia, Sardegna, Emilia-Romagna, Marche 등은 와인 구역 레이어 없음. Puglia·Campania·Abruzzo는 접속 또는 라이선스 문제 | - | EU_PDO로 대체 |

Veneto·Lazio 레이어 이름도 open-wine-map의 코드에서 확인한 값이다. 메타데이터를 읽은 뒤 스크립트의 `licensed`를 `True`로 바꾸면 쓸 수 있다.

## Vigna (2026-12-23 추가)

- [Vigna 목록](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:VineyardMentions) 85건, CC0. 2021-12-09 자치도 결정으로 등록된 목록이며, 그 뒤 등록된 이름은 없다.
- **EPSG:25832로 받아 WGS84로 옮긴다.** EPSG:4326 응답은 소수 넷째 자리(약 10 m)로 반올림되어 85건 중 36건의 도형이 깨진다. 25832 응답은 85건 모두 정상이다.
- `uv run scripts/build_italy_national.py --only-vigna --download`는 이 파일과 `.tmp/italy/vigna.json`(origins.json에 넣을 85건)만 만든다.
- 이름은 원본의 대문자 표기를 읽기 쉽게 바꾸고, 한 칸에 두 언어가 든 두 건은 `/`로 나눴다. 철자는 고치지 않았다.

## 위성 화면 (2026-12-23 추가)

| 산지 | 영상 | 라이선스 |
|---|---|---|
| Montalcino, Bolgheri | Regione Toscana 2021, 20 cm (Chianti Classico와 같은 소스) | CC BY 4.0 |
| Alto Adige | [Provincia autonoma di Bolzano Orthofoto 2023](https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Orthoimagery:Aerial-2023-RGB), 20 cm. 자치도 밖은 투명 | CC BY 4.0 |
| Valpolicella, 그 외 이탈리아 | Esri World Imagery | 기존 사용 조건과 같다 |

Veneto의 2024년 정사영상은 접속되지만 [출처 표기](https://www.regione.veneto.it/web/ambiente-e-territorio/ortofoto)가 "AGEA – TUTTI I DIRITTI RISERVATI"라 쓰지 않는다.

## 명칭과 등급

- 현재 등록된 명칭: [eAmbrosia](https://ec.europa.eu/agriculture/eambrosia/geographical-indications-register/). DOC와 DOCG 구분은 여기에 없어 [MASAF 목록](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/4625)의 등록번호로 붙인다. MASAF 목록은 405개까지이며 그 뒤 등록된 이름은 따로 확인했다.
  - Nizza·Canelli DOCG: 피에몬테 자료의 `tipo`. [Friuli](https://aisitalia.it/Disciplinari/Friuli%20Venezia%20Giulia/DOC/Friuli%20o%20Friuli%20Venezia%20Giulia%20-%20Furlanija%20o%20Furlanija%20Julijska%20Krajina.pdf)·[delle Venezie](https://aisitalia.it/Disciplinari/Trentino/Delle%20Venezie.pdf) DOC: 생산 규정 제1조.
  - Bosco Eliceo·Colli Lanuvini·Est! Est!! Est!!! di Montefiascone은 목록의 DOC 구간(74~405번)에 있으나 등급 칸이 "DO"이거나 비어 있어 DOC로 읽었다.
- UGA 철자: 원본은 움라우트를 OE·UE로 적는다. [Südtirol Wein 목록](https://www.suedtirolwein.com/images/publikationen/folder_de.pdf)에 맞춰 Küchelberg, Prazöll, Söll로 고쳤다. 원본 90건 중 Tramin의 4곳은 같은 도형이 두 이름(Söll / Tramin-Söll 등)으로 들어 있어 하나로 합쳤고, 그 결과가 공식 86곳과 같다.

## 경계 선택 규칙

1. 주정부 경계는 그 주가 산지 전체를 덮을 때만 쓴다. EU_PDO 면적의 3%를 넘는 부분이 주 밖에 있으면 EU_PDO를 쓴다. 주 경계에서 잘린 산지를 전체처럼 보이지 않게 하기 위해서다.
2. 비교할 EU_PDO가 없으면 넣지 않고 보고서의 `skipped`에 남긴다. 규정으로 한 주 안에 있음이 확인된 이름만 예외다: Toscana, Colli della Toscana Centrale, Alta Valle della Greve, [Montecastelli](https://spaghettitaliani.com/DisciplinariVini/422.pdf), [Val di Magra](https://win.spaghettitaliani.com/DisciplinariVini/424.pdf), [Mitterberg](https://www.bz.camcom.it/sites/default/files/uploaded_files/DM_27022020_IGT%20Mitterberg.pdf)(지금은 싣지 않고 볼차노 자치도 범위 확인에만 쓴다), [Canelli](https://www.regione.piemonte.it/web/sites/default/files/media/documenti/2023-08/disciplinare_di_produzione_della_denominazione_di_origine_controllata_e_garantita_dei_vini_canelli.pdf).
3. 두 자료 모두 없으면 비워 둔다.

## 남은 한계

- IGT는 등록 119개 중 6개만 있다. 나머지 113개는 받을 수 있는 경계가 없거나(111), 주 자료는 있어도 산지 전체를 덮는지 확인하지 못했다(Vigneti delle Dolomiti, Costa Toscana).
- PDO 3개는 빠졌다. Emilia-Romagna, Cirò Classico, Casauria는 2021년 이후 등록되어 EU_PDO에 없다.
- 알토 아디제의 하위 구역(Santa Maddalena, Terlano 등)은 볼차노 자료에 도형이 있지만 넣지 않았다. 원산지 하나에 하위 구역 종류를 하나만 둘 수 있어 UGA를 택했다.
- 피에몬테의 `Barbera d'Asti Superiore "Nizza"`(지금은 별도 DOCG)와 `Pinerolese Nebbiolo`(와인 유형)는 넣지 않았다.
- 발폴리첼라는 Veneto 라이선스를 확인하기 전까지 지자체 단위 참고 경계다. Classica·Valpantena는 나누지 않는다.
- 생산자·와인·포도밭은 추가하지 않았다. 지형은 이탈리아 전역을 덮는 기존 `italy-terrain`을 쓴다. 새 산지는 TINITALY 10m가 아니라 Mapzen 지형으로 보인다.
- 화면 기본 위치는 만든 경계의 범위에 맞췄다.

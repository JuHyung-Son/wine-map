# 오스트리아 데이터 출처 (2026-12-22, Ried는 2026-12-23, 이슈 #163)

## 수록한 것: EU 원산지(g.U.) 24곳의 참고 경계

- 파일: `web/public/data/{wachau,kamptal,kremstal,austria}.geojson`. `uv run scripts/build_austria.py pdo`로 만든다.
- 원자료: Candiago et al. 2022, *A geospatial inventory of regulatory information for wine protected designations of origin in Europe* (`EU_PDO.gpkg`, [논문](https://doi.org/10.1038/s41597-022-01513-0), [자료 모음](https://doi.org/10.6084/m9.figshare.c.5877659.v1)).
- 실제로 쓴 파일: 작업을 시작할 때 figshare에 접속할 수 없어 공개 저장소 [AirDropFortheMOON21312/winemap](https://github.com/AirDropFortheMOON21312/winemap)의 WGS84 단순화 사본을 커밋 `4a683412`과 SHA-256으로 고정해 받았다. 정부가 배포한 자료가 아니라 연구 자료의 제3자 가공본이다.
- 라이선스: 사본의 README와 논문은 CC BY 4.0이라고 적는다. 이슈 #163과 다른 저장소는 원 데이터셋을 CC0으로 적지만 figshare 원문은 확인하지 못했다. 더 엄격한 CC BY 4.0으로 표기한다. 두 경우 모두 출처를 밝히면 상업적 이용과 가공이 허용된다.

### 한계

- 게마인데(시·읍·면) 전체를 칠한 자료다. 실제 포도밭이나 법정 경계가 아니다. 모든 도형에 `approx: true`를 넣고 점선으로 그리며 줌 12부터 숨긴다.
- 2026-12-23에 받은 원본 `EU_PDO.gpkg`와 24곳을 모두 대조했다. 면적 차이는 0.07~0.61%, 경계의 최대 거리(Hausdorff)는 58~79m다.
- 여러 산지에 걸친 게마인데 때문에 이웃 산지가 겹친다: Leithaberg–Neusiedlersee 약 97㎢, Vulkanland Steiermark–Weststeiermark 약 152㎢, Vulkanland Steiermark–Südsteiermark 약 117㎢, Weinviertel–Wagram 약 35㎢.
- 원자료는 2021-11-04 이후의 변경을 담지 않는다. `PDO-AT-A0226`은 원자료에서 Süd-Oststeiermark이며, [시행규정 (EU) 2024/3227](https://eur-lex.europa.eu/eli/reg_impl/2024/3227/oj/eng/pdf)로 이름이 Vulkanland Steiermark로 바뀌었다. 범위도 바뀌었는지는 확인하지 못했다.
- Rosalia와 Ruster Ausbruch는 [DAC 목록](https://www.austrianwine.com/our-wine/strategy-for-origin-marketing/qualitaetswein-with-regional-typicity-dac)에는 있지만 이 자료에 없어 수록하지 않았다.

## 수록한 것: 단일 포도밭(Ried) 4,529곳

| 파일 (`web/public/data/`) | 곳 | 크기 (gzip) |
|---|---|---|
| `wachau-rieden.geojson` | 181 (하위 밭 35) | 283KB (50KB) |
| `kamptal-rieden.geojson` | 208 (하위 밭 26) | 335KB (61KB) |
| `kremstal-rieden.geojson` | 216 (하위 밭 32) | 290KB (47KB) |
| `niederoesterreich-rieden.geojson` | 2,609 (하위 밭 411) | 3.5MB (588KB) |
| `burgenland-rieden.geojson` | 1,315 (하위 밭 336) | 1.5MB (251KB) |

`uv run scripts/build_austria.py rieden [--noe FILE] [--bgld FILE...] [--catalog origins.json]`로 만든다. 파일을 주지 않으면 두 WFS에서 받는다.

### 출처와 라이선스

- **Niederösterreich**: [Weinbau Rieden](https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476), WFS `OGD:RLF_WEINBAU_RIEDEN` (`sdi.noe.gv.at`). 3,333건, `LASTUPDATE` 2026-12-18, 전부 `UMSETZUNG_STATUS=Verordnung`. CC BY 4.0 ([메타데이터](https://www.data.gv.at/api/hub/repo/datasets/a22e57c2-bbb0-4fb9-a731-b7f675e48476.rdf?useNormalizedId=true&locale=de)). 받은 파일 SHA-256 `82e2efe8…f817d`.
- **Burgenland**: [Weinbauriede Burgenland](https://geometadatensuche.inspire.gv.at/metadatensuche/srv/api/records/0d85d834-248b-41d6-b645-b95f57b1e2b3), INSPIRE WFS `elu:ExistingLandUseObject` (`haleconnect.com`). 1,315건, 객체의 `beginLifespanVersion`은 2020-08-05로 되어 있다(표본 확인). 한 번에 1,000건까지만 주므로 `startIndex`로 나눠 받는다.
- **Burgenland 라이선스 표기가 서로 다르다.** 오스트리아 INSPIRE 목록은 `Creative Commons Namensnennung 4.0 International (CC BY 4.0)`, © Amt der Burgenländischen Landesregierung으로 적는다. WFS가 가리키는 메타데이터는 데이터셋에 "Es gelten keine Bedingungen"과 "Bedingungen unbekannt"를 함께, 서비스에는 "Es gelten keine Bedingungen"과 독일 연방 GeoNutzV 링크를 적는다. 공개 접근 제한은 모두 없음이다. 가장 분명하고 엄격한 CC BY 4.0을 따라 출처를 표시한다. 확실히 하려면 주 정부(Abteilung 2, GIS-Koordination)에 확인해야 한다.

### 소속 산지

- Niederösterreich는 원본의 게마인데와 정치구(Bezirk)를 [Weingesetz 2009 § 21 Abs. 3](https://www.jusline.at/gesetz/weing/paragraf/21.pdf)(2023-07-21 시행)의 목록과 맞춰 정한다. 도형의 겹침은 쓰지 않는다. 목록에 없는 Emmersdorf an der Donau와 Schönbühel-Aggsbach의 27곳은 주 전체 원산지인 Niederösterreich로만 둔다.
- 법 조문은 웹 요약 도구로 두 사이트([gesetzefinden.at](https://gesetzefinden.at/bundesrecht/bundesgesetze/20006524/para-21), jusline.at)에서 읽었고 두 목록이 같았다. 연방 법령 사이트(RIS)의 현행 통합본은 직접 확인하지 않았다.
- EU 자료의 산지 경계와 견주면 절반 이상이 밖에 있는 Ried는 니더외스터라이히에서 10곳이다. 8곳은 Atzenbrugg·Würmla로, EU 자료는 Traisental에 넣지 않았지만 법은 Traisental에 넣는다. 나머지 2곳은 게마인데 경계에 걸친 밭이다.
- Burgenland 원본에는 게마인데도 산지도 없다. § 21이 주 전체를 Burgenland로 정하므로 `burgenland`로만 두고 Leithaberg·Neusiedlersee·Mittelburgenland·Eisenberg·Rosalia는 추정하지 않는다. 식별번호 앞 다섯 자리가 지적 게마인데 번호로 보이지만 문서로 확인하지 못해 쓰지 않았다.

### 처리와 제외

- 원본 119건은 `Weinbauflur ohne Riednamen`(이름 없는 포도밭)이라 뺐다: Wachau 21, Kamptal 21, Kremstal 5, 그 밖 72.
- `WEINBAURIEDE2`가 `keine Subriede`가 아니면 하위 밭으로 따로 둔다. Niederösterreich 원본은 상위 밭 도형에서 하위 밭을 빼 놓았고, Burgenland 원본은 상위 밭이 하위 밭을 포함한다. 둘 다 원본대로 두었다.
- 유효하지 않은 도형(Niederösterreich 25건)을 고치고 최대 4m까지 단순화했다. 작은 밭은 면적 변화가 3%를 넘지 않게 덜 단순화한다. 좌표는 소수 다섯째 자리(약 1m)다.
- 건수, 속성, 상태, 좌표계, 범위가 예상과 다르거나 식별자가 겹치면 빌드가 실패한다.

### 한계

- Ried 경계는 시행령이 정한 구역이며 심은 포도밭이나 소유 경계가 아니다. Niederösterreich 3,333건의 면적 합은 약 80,000헥타르로 주의 포도밭 26,732헥타르보다 훨씬 넓다.
- `content/origins.json`에는 Wachau·Kamptal·Kremstal의 605곳만 넣는다. 웹 번들이 779KB(gzip 41KB) 늘어난다. 나머지 3,924곳은 `content/origin-units/{niederoesterreich,burgenland}.json`에 두고(`build_austria.py units`), 웹은 그중 하나를 처음 열 때 해당 주의 파일만 받는다. 서버는 두 파일을 함께 읽어 검색에 쓴다. 클릭·검색·상세 패널은 605곳과 같고, 산지 메뉴와 산지 패널의 목록에는 넣지 않는다.
- Burgenland 원본에는 마을 이름이 없어 이름이 같은 Ried를 검색 결과에서 구분할 수 없다.
- 고도·경사·향은 계산하지 않았다.
- Steiermark는 [시행령 도면](https://www.ris.bka.gv.at/Dokumente/LgblAuth/LGBLA_ST_20260518_37/LGBLA_ST_20260518_37.pdf)만 있고 공개 데이터셋과 라이선스를 찾지 못했다. Wien·Kärnten도 찾지 못했다. 세 주는 제외했다.
- [riedenkarten.at](https://riedenkarten.at)은 재사용 라이선스를 확인하지 못해 쓰지 않는다. 마을(게마인데) 경계는 수록하지 않았다.

## 지형

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)를 쓴다. [출처 표기](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)에 오스트리아 DGM(© offene Daten Österreichs)이 포함된다. 범위는 포도밭이 있는 동부 `[14.7, 46.5, 17.3, 49.0]`이며, 케른텐 서부·잘츠부르크·티롤·포어아를베르크에는 3D 지형이 없다. 아카이브는 아직 만들지 않았다.

## 위성 배경

[basemap.at](https://basemap.at) 정사영상 `bmaporthofoto30cm`(CC BY 4.0, 줌 19까지)를 쓴다. 국경 밖은 흰색으로 칠하거나 404를 주므로 서버가 흰 부분을 투명하게 바꾸고, 그 자리에는 공통 위성 배경이 보인다. 촬영 구역이 달라 생기는 색 경계는 Esri보다 옅지만 남아 있다(예: 장크트푈텐 남쪽 북위 48.02도).

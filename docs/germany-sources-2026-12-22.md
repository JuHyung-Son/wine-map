# 독일 산지 출처·라이선스 (2026-12-22, 이슈 #164)

## 수록 범위

| 산지 ID | 내용 | 단일 포도밭 | 경계 근거 |
|---|---|---:|---|
| `mosel` | Mosel, 베라이히 5개 | 455 | LWK 명부 |
| `rheinhessen` | Rheinhessen, 베라이히 3개 | 412 | LWK 명부 |
| `pfalz` | Pfalz, 베라이히 2개 | 322 | LWK 명부 |
| `nahe` | Nahe | 251 | LWK 명부 |
| `mittelrhein` | Mittelrhein | 95 | LWK 명부 |
| `ahr` | Ahr | 38 | LWK 명부 |
| `germany` | Rheingau, Hessische Bergstraße, Franken, Württemberg, Baden, Saale-Unstrut, Sachsen | 없음 | EU PDO 목록, 지자체 단위 참고 범위 |

합계 1,573곳이다. 명부 1,586행 가운데 단일 포도밭에 속하지 않는 "Einzellagenfrei" 13행은 산지 외곽을 합칠 때만 쓰고 밭으로는 싣지 않는다. Mittelrhein은 이슈의 핵심 5곳이 아니지만, 같은 공식 명부에 밭 경계가 모두 있어 참고 범위 묶음에 넣지 않고 따로 두었다. 그로스라게(Großlage)는 각 밭의 `grosslage` 속성으로만 담았다.

## 1. 라인란트-팔츠 농업회의소(LWK) 포도밭 명부

- 원본 레이어: `lwk:Weinlagen`, EPSG:25832, MultiPolygon. 필드는 `wlg_nr`(명부 번호), `datum`, `suchfeld`, `suchfeld_1`, `anbaugebie`, `bereich`, `grosslage`, `wlg_name`, `gemeinde`, `gemarkunge`, `rebflache_`(ha), `gem_info`.
- 원본 서비스: `http://weinlagen.lwk-rlp.de/geoserver/lwk/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=lwk:Weinlagen&outputFormat=shape-zip`. 이 환경에서는 접속하지 않았다.
- **실제로 쓴 파일**: ldproxy 저장소가 예제 데이터로 공개한 SQL 덤프([vineyards.dml.sql](https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards/db), 커밋 `fd85a72`, SHA-256 `dfaeaef5…7c12`). 모든 행의 `datum`이 2021-10-06이다. 원본과 대조하지 못했으므로 "LWK 자료의 제3자 사본"이다.
- 라이선스: [ldproxy 문서](https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards)는 [Datenlizenz Deutschland – Namensnennung – 2.0](https://www.govdata.de/dl-de/by-2-0)이라고 적고 [LWK 이용 조건](http://weinlagen.lwk-rlp.de/portal/nutzungsbedingungen.html)을 가리킨다. **LWK 이용 조건 원문은 열리지 않아 직접 읽지 못했다.** dl-de/by-2-0이 맞다면 상업적 이용·가공·재배포가 되며, 제공자 이름·라이선스 링크·데이터 링크·변경 사실을 표시해야 한다. 화면 출처와 파일 메타데이터에 모두 넣었다.
- 가공: WGS84 변환, 밭은 최대 4m, 산지 외곽은 최대 12m 단순화. 밭별 면적 차이가 3%(외곽 5%)를 넘으면 더 촘촘히 남긴다. 산지 외곽은 등록된 밭의 합집합이고 폭 30m 이하의 틈은 메웠다. LWK가 발표한 산지 경계선이 아니다.

빠진 것:

- 2021-10-06 이후의 변경
- 자를란트주의 모젤 밭, 노르트라인베스트팔렌주의 미텔라인 밭
- Scharzhofberg. 유명한 밭이지만 덤프에 행이 없다. 추정해서 그리지 않았다.

## 2. EU 와인 원산지 목록 (Candiago et al. 2022)

- 논문: [Scientific Data 9, 394](https://doi.org/10.1038/s41597-022-01513-0). 원본 `EU_PDO.gpkg`는 [Figshare 20059341](https://doi.org/10.6084/m9.figshare.20059341)에 있다.
- **실제로 쓴 파일**: winemap 프로젝트가 단순화해 담은 [pdo_DE.geojson](https://github.com/AirDropFortheMOON21312/winemap/blob/4a683412831f22e49c8bddc50f80859b547dfd24/data/pdo_DE.geojson)(커밋 `4a68341`, SHA-256 `f03308fb…0b7a`). 원본 gpkg가 아니며 좌표가 소수점 넷째 자리까지다.
- 의미: 규정 문서에 나온 지자체 전체를 합친 도형이고 2021-11-04까지의 문서만 반영한다(논문 본문). 실제 포도밭보다 훨씬 넓어서 모두 `approx: true`로 표시하고 z12부터 숨긴다.
- 라이선스: 이슈와 [open-wine-map](https://github.com/devloed-com/open-wine-map/blob/HEAD/GEOMETRY_SOURCES.md)은 CC0, winemap README는 CC BY 4.0이라고 적는다. Figshare 페이지를 직접 확인하지 못했다. 둘 중 더 엄격한 CC BY 4.0에 맞춰 출처를 표기했으므로 어느 쪽이든 조건을 지킨다. 논문에 따르면 지자체 도형의 원천은 EuroGeographics의 EuroRegionalMap이다.
- 알려진 오차: open-wine-map은 Baden과 Württemberg가 군(Landkreis) 단위로 그려져 있으며, Württemberg에 Leonberg·Ravensburg·Oberderdingen이 빠지고 Rhein-Neckar-Kreis 전체가 들어갔다고 기록한다. 두 산지는 서로 겹친다. 화면 설명에 "현재 생산 규정의 경계와 다를 수 있다"고 적었다.

## 3. 아직 넣지 못한 공식 자료

| 자료 | 호스트 | 상태 |
|---|---|---|
| LWK 명부 최신판 | `weinlagen.lwk-rlp.de` | 접속 필요. 받으면 `REGISTER`와 `COUNTS`, `EDITION`을 갱신한다 |
| EU_PDO.gpkg 원본 | `figshare.com`, `ndownloader.figshare.com` | 접속 필요. 단순화 사본을 대체 |
| BFD5W 포도밭 토양도 | `www.lgb-rlp.de`, `www.geoportal.rlp.de` | 정확한 서비스 주소와 라이선스 원문 미확인 |
| Baden·Württemberg의 게마르쿵 | `owsproxy.lgl-bw.de` (`/owsproxy/wfs/WFS_LGL-BW_ALKIS_VGr_KatGr_E`, `nora:v_al_gemarkung`) | open-wine-map 기록 기준 dl-de/by-2-0. 생산 규정의 게마르쿵 목록과 합쳐 외곽을 다시 만들 수 있다 |
| 생산 규정(Produktspezifikation) | `www.ble.de` | 위 목록의 원문 |
| Rheingau, Franken, Baden, Württemberg의 단일 포도밭 | — | 재사용할 수 있는 공개 벡터 자료를 찾지 못했다. Hessen은 HLNUG의 Weinbaustandort 자료, BW는 LGRB Weinbauatlas가 후보지만 라이선스와 벡터 제공 여부를 확인하지 못했다 |

## 4. 가이드 사실의 출처

- 밭 이름·위치·개수: LWK 명부 덤프에서 직접 셌다.
- 면적·품종·토양: 독일와인협회의 [Mosel](https://www.winesofgermany.com/our-regions/growing-area/72/mosel), [Pfalz](https://www.winesofgermany.com/our-regions/growing-area/68/pfalz), [Mittelrhein](https://www.winesofgermany.com/our-regions/growing-area/71/mittelrhein) 페이지. Rheinhessen·Nahe·Ahr 페이지는 읽지 못해 품종·토양을 쓰지 않았다.

## 재현

`uv run scripts/build_germany.py --catalog <파일>`. 두 원본의 SHA-256, 행 수, 기준일이 다르면 실패한다. `--catalog`는 `content/origins.json`에 넣을 산지·밭 목록을 쓴다.

## PMTiles를 쓰지 않은 이유

산지별 GeoJSON이 0.1~1.1MB(gzip 최대 약 190KB)이고, `viewportSources`가 화면에 들어온 산지의 파일만 받는다. 이미 있는 `bordeaux-appellations.geojson`(3.2MB)보다 작다. 벡터 타일로 바꾸면 데이터 업로드와 Go 변경이 더 필요하고 얻는 것이 적다.

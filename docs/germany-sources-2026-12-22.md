# 독일 산지 출처·라이선스 (2026-12-22, 이슈 #164)

> **2026-12-23 큐레이션:** 핵심 산지 8곳만 남기고 산지마다 외곽선 하나씩만 그린다. 단일 포도밭(Einzellage) 파일 6개와 나머지 산지를 묶은 `germany.geojson`은 삭제했다.

## 수록 범위

| 산지 ID | 이름 | 경계 근거 | 표시 |
|---|---|---|---|
| `mosel` | Mosel | LWK 명부 | 일반화한 외곽선 |
| `pfalz` | Pfalz | LWK 명부 | 일반화한 외곽선 |
| `rheinhessen` | Rheinhessen | LWK 명부 | 일반화한 외곽선 |
| `nahe` | Nahe | LWK 명부 | 일반화한 외곽선 |
| `ahr` | Ahr | LWK 명부 | 일반화한 외곽선 |
| `rheingau` | Rheingau | EU PDO 목록 | 지자체 단위 참고 범위 |
| `franken` | Franken | EU PDO 목록 | 지자체 단위 참고 범위 |
| `baden` | Baden | EU PDO 목록 | 지자체 단위 참고 범위 |

뺀 산지는 Mittelrhein, Hessische Bergstraße, Württemberg, Saale-Unstrut, Sachsen 5곳이다. `AGENTS.md`의 큐레이션 원칙(나라마다 핵심 산지만 고르고 `catchAll` 묶음을 쓰지 않는다)에 따랐다. 다시 넣을 때는 하나씩 이름·경계·가이드를 갖춘다.

단일 포도밭을 뺀 이유도 같다. 명부의 밭 1,573곳을 골라내지 않고 모두 올린 덤프였다. 명부는 이제 다섯 산지의 외곽선을 만드는 재료로만 쓴다.

## 1. 라인란트-팔츠 농업회의소(LWK) 포도밭 명부

- 원본 레이어: `lwk:Weinlagen`, EPSG:25832, MultiPolygon. 필드는 `wlg_nr`(명부 번호), `datum`, `suchfeld`, `suchfeld_1`, `anbaugebie`, `bereich`, `grosslage`, `wlg_name`, `gemeinde`, `gemarkunge`, `rebflache_`(ha), `gem_info`.
- 원본 서비스: `http://weinlagen.lwk-rlp.de/geoserver/lwk/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=lwk:Weinlagen&outputFormat=shape-zip`. 이 환경에서는 접속하지 않았다.
- **실제로 쓴 파일**: ldproxy 저장소가 예제 데이터로 공개한 SQL 덤프([vineyards.dml.sql](https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards/db), 커밋 `fd85a72`, SHA-256 `dfaeaef5…7c12`). 모든 행의 `datum`이 2021-10-06이다. 원본과 대조하지 못했으므로 "LWK 자료의 제3자 사본"이다.
- 라이선스: [ldproxy 문서](https://github.com/ldproxy/ldproxy/tree/fd85a72803acb99a2a07765f2c3fa615d66ec388/demo/vineyards)는 [Datenlizenz Deutschland – Namensnennung – 2.0](https://www.govdata.de/dl-de/by-2-0)이라고 적고 [LWK 이용 조건](http://weinlagen.lwk-rlp.de/portal/nutzungsbedingungen.html)을 가리킨다. **LWK 이용 조건 원문은 열리지 않아 직접 읽지 못했다.** dl-de/by-2-0이 맞다면 상업적 이용·가공·재배포가 되며, 제공자 이름·라이선스 링크·데이터 링크·변경 사실을 표시해야 한다. 화면 출처와 파일 메타데이터에 모두 넣었다.
- 가공: 산지마다 EPSG:25832에서 등록된 밭을 모두 합친 뒤 600m 닫힘 연산(넓혔다가 다시 줄임)으로 약 1.2km 이하의 틈을 메우고, 밭 둘레에 60m 여유를 둔다. 안쪽 구멍은 모두 메우고 20ha 미만의 조각은 버린 다음 30m로 단순화해 WGS84로 바꾼다. 이웃 산지와 겹치는 곳은 나중에 만드는 산지(Rheinhessen이 마지막)를 잘라 낸다.
- 결과: 다섯 산지 모두 안쪽 구멍이 없고 등록된 밭 면적의 99.5% 이상을 담는다. 빌드는 구멍, 이웃과의 겹침, 99% 미만의 포함률이 나오면 실패한다.

  | 산지 | 조각(이전) | 외곽선 면적 | 등록된 밭 면적 | 밭 포함률 |
  |---|---:|---:|---:|---:|
  | Mosel | 15 (558) | 426.5km² | 191.9km² | 99.81% |
  | Pfalz | 11 (372) | 546.0km² | 356.6km² | 99.95% |
  | Nahe | 18 (212) | 196.8km² | 90.0km² | 99.88% |
  | Ahr | 2 (58) | 23.3km² | 10.6km² | 100.00% |
  | Rheinhessen | 3 (193) | 914.3km² | 563.0km² | 99.54% |

- 의미: 실제 포도밭보다 넓고, LWK가 발표한 산지 경계선이 아니다. 단일 포도밭에 속하지 않는 "Einzellagenfrei" 13행도 합칠 때 넣는다.

빠진 것:

- 2021-10-06 이후의 변경
- 자를란트주의 모젤 밭
- Scharzhofberg. 유명한 밭이지만 덤프에 행이 없다. 추정해서 그리지 않았다.
- 20ha 미만으로 따로 떨어진 밭

## 2. EU 와인 원산지 목록 (Candiago et al. 2022)

- 논문: [Scientific Data 9, 394](https://doi.org/10.1038/s41597-022-01513-0). 원본 `EU_PDO.gpkg`는 [Figshare 20059341](https://doi.org/10.6084/m9.figshare.20059341)에 있다.
- **실제로 쓴 파일**: winemap 프로젝트가 단순화해 담은 [pdo_DE.geojson](https://github.com/AirDropFortheMOON21312/winemap/blob/4a683412831f22e49c8bddc50f80859b547dfd24/data/pdo_DE.geojson)(커밋 `4a68341`, SHA-256 `f03308fb…0b7a`). 원본 gpkg가 아니며 좌표가 소수점 넷째 자리까지다.
- 의미: 규정 문서에 나온 지자체 전체를 합친 도형이고 2021-11-04까지의 문서만 반영한다(논문 본문). 실제 포도밭보다 훨씬 넓어서 모두 `approx: true`로 표시하고 z12부터 숨긴다.
- 라이선스: 이슈와 [open-wine-map](https://github.com/devloed-com/open-wine-map/blob/HEAD/GEOMETRY_SOURCES.md)은 CC0, winemap README는 CC BY 4.0이라고 적는다. Figshare 페이지를 직접 확인하지 못했다. 둘 중 더 엄격한 CC BY 4.0에 맞춰 출처를 표기했으므로 어느 쪽이든 조건을 지킨다. 논문에 따르면 지자체 도형의 원천은 EuroGeographics의 EuroRegionalMap이다.
- 쓰는 산지: Rheingau(`PDO-DE-A1273`), Franken(`PDO-DE-A1267`), Baden(`PDO-DE-A1264`). 도형은 더 단순화하지 않고 산지별 파일로 나눴다.
- 알려진 오차: open-wine-map은 Baden이 군(Landkreis) 단위로 그려져 있다고 기록한다. 그래서 다른 산지보다도 훨씬 넓다. Rheingau에는 카셀 부근에 따로 떨어진 조각이 하나 있다. 화면 설명에 "현재 생산 규정의 경계와 다를 수 있다"고 적었다.

## 3. 아직 넣지 못한 공식 자료

| 자료 | 호스트 | 상태 |
|---|---|---|
| LWK 명부 최신판 | `weinlagen.lwk-rlp.de` | 접속 필요. 받으면 `REGISTER`와 `COUNTS`, `EDITION`을 갱신한다 |
| EU_PDO.gpkg 원본 | `figshare.com`, `ndownloader.figshare.com` | 접속 필요. 단순화 사본을 대체 |
| BFD5W 포도밭 토양도 | `www.lgb-rlp.de`, `www.geoportal.rlp.de` | 정확한 서비스 주소와 라이선스 원문 미확인 |
| Baden의 게마르쿵 | `owsproxy.lgl-bw.de` (`/owsproxy/wfs/WFS_LGL-BW_ALKIS_VGr_KatGr_E`, `nora:v_al_gemarkung`) | open-wine-map 기록 기준 dl-de/by-2-0. 생산 규정의 게마르쿵 목록과 합쳐 외곽을 다시 만들 수 있다 |
| 생산 규정(Produktspezifikation) | `www.ble.de` | 위 목록의 원문 |
| Rheingau, Franken, Baden의 포도밭 | — | 외곽선을 좁힐 재료로 필요하지만 재사용할 수 있는 공개 벡터 자료를 찾지 못했다. Hessen은 HLNUG의 Weinbaustandort 자료, BW는 LGRB Weinbauatlas가 후보지만 라이선스와 벡터 제공 여부를 확인하지 못했다 |

## 4. 가이드 사실의 출처

- 면적·품종·토양·기후·역사: 독일와인협회의 산지별 페이지 [Mosel](https://www.winesofgermany.com/our-regions/growing-area/72/mosel), [Pfalz](https://www.winesofgermany.com/our-regions/growing-area/68/pfalz), [Rheinhessen](https://www.winesofgermany.com/our-regions/growing-area/70/rheinhessen), [Nahe](https://www.winesofgermany.com/our-regions/growing-area/73/nahe), [Ahr](https://www.winesofgermany.com/our-regions/growing-area/64/ahr), [Rheingau](https://www.winesofgermany.com/our-regions/growing-area/69/rheingau), [Franken](https://www.winesofgermany.com/our-regions/growing-area/66/franken), [Baden](https://www.winesofgermany.com/our-regions/growing-area/65/baden). 2026-12-23에 읽었고 면적은 2025년 자료다.
- 밭과 마을의 이름·위치, 베라이히와 그로스라게 소속: LWK 명부 덤프. Doctor, Calmont 같은 밭은 지도에 그리지 않으므로, 가이드에 남긴 밭 이름은 지도에 없다고 적거나 라벨을 읽는 배경 설명으로만 썼다.
- 떨어진 조각과 이웃 산지의 위치: 이 저장소의 경계 파일에서 확인했다.
- 산지마다 외곽선이 하나여서 `web/guideQuality.ts`의 최소 표시 구역 수(4곳)에 못 미친다. 핵심 산지로 골라 일부러 외곽선만 그린 것이므로, 소유자 승인에 따라 이 8곳만 기준을 1곳으로 낮췄다(`SINGLE_OUTLINE_REGIONS`). 가이드 8개 모두 검색엔진 색인 대상이고 사이트맵에 들어간다. 본문·출처 기준은 그대로 적용한다.

## 재현

`uv run scripts/build_germany.py --catalog <파일>`. 두 원본의 SHA-256, 행 수, 기준일이 다르면 실패한다. `--catalog`는 `content/origins.json`에 넣을 산지 목록을 쓴다.

## PMTiles를 쓰지 않은 이유

산지마다 작은 GeoJSON 하나뿐이고, `viewportSources`가 화면에 들어온 산지의 파일만 받는다. 벡터 타일로 바꾸면 데이터 업로드와 Go 변경이 더 필요하고 얻는 것이 적다.

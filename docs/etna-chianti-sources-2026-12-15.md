# 에트나·키안티 클라시코 지리 자료 확인 — 2026-12-15

기준은 #11 작성 당시 운영 수치가 아니라 `ab8e3d0`의 제품 파일이다. [12월 13일 보강](italy-checklist-audit.md)으로 키안티 생산자 4곳과 에트나 1곳이 이미 추가돼 있었다. 아래 링크는 별도 표기가 없으면 2026-12-15 확인했다. 새로 가져온 좌표는 ANNCSU의 주소점 1개뿐이다.

| 항목 | 변경 전 → 후 | 남은 공백 |
|---|---|---|
| 키안티 생산자 주소·대표점 | 309 → 310/315 | 5곳 |
| 키안티 DOCG / UGA | 공식 DOCG 1개 유지 / GIS 5 + 근사 6 유지 | UGA 6개 공식 벡터 |
| 키안티 명명 밭 | 참고면 18/35 유지 | 점만 4, 도형 없음 13 = 경계 없음 17 |
| 에트나 생산자 | 92 → 92/150 | 58곳 |
| 에트나 DOC | 저배율 근사 1개 유지 | 법정 전체 경계 |
| 에트나 Contrada | 근사면 18 → 18/133, 라벨점 18 → 18, 독립 공식 핀 0 → 0 | 면 없는 115개, 공식 경계는 133개 모두 미확보 |
| 에트나 명명 밭 | 도형 0/11 유지 | 11개 |

## 키안티 생산자

- **Az. Colombaio** (`it-chianti-az-colombaio`): [협회 명부](https://www.chianticlassico.com/aziende/az-colombaio/)만으로는 주소를 알 수 없다. 기존 뀌베 Gaspero를 [협회 카탈로그 p.56](https://www.chianticlassico.com/wp-content/uploads/2026/02/Chianti-Classico-Collection-2026-catalogo-web-1.pdf#page=56)의 Fattoria Il Colombaio·공식 도메인과 [생산자 제품 페이지](https://fattoriailcolombaio.com/product/gaspero/)에서 대조했다. [공식 연락처](https://fattoriailcolombaio.com/contact/)는 Strada di Serfignano 3, Abbadia Isola, Monteriggioni. 협회·생산자 웹 자료는 공식 사실 대조용이며 별도 자유 이용 허락을 확인하지 못해 이미지·지도는 전재하지 않았다.
- **좌표 원본**: Agenzia delle Entrate / Istat, [ANNCSU Indirizzi Toscana](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_TOSC), [공식 배포 메타데이터](https://www.dati.gov.it/node/view-dataset/dataset?id=c069fc68-1d79-4eb4-a01f-c78da6bd053f), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `INDIR_TOSC_20261201.csv`에서 F598 / STRADA DI SERFIGNANO / 3은 1건(접근점 24262333). 경도·위도 소수점 쉼표만 변환해 [11.203854, 43.3929521]로 수록했다. [METODO 4](https://www.anncsu.gov.it/.allegati/metadata_indirizzario.json)는 지리 DB에서 간접 취득한 값이며 현장 측량이 아니다.
- 이 주소점은 **DOCG 밖**에 있다. [생산자 길찾기](https://maps.app.goo.gl/3XCgWkz6JhnfvA9R7)(Google Maps, 재사용 안 함) 및 [OSM 숙박 건물](https://www.openstreetmap.org/way/192934493)(© OpenStreetMap contributors, ODbL)과도 다르다. 숙박시설 위치나 방문 입구로 안내하지 말고, 밭·소유지·UGA 위치로 촬영하지 않는다.
- **L’Acero**: [공식 연락처](https://lacerowine.it/recapiti/) Via Roma 11, Radda in Chianti에 ANNCSU 접근점 4개, [Regione Toscana Iter.Net](https://dati.toscana.it/api/3/action/package_show?id=grafo-civici) [civici](https://www502.regione.toscana.it/geoscopio/download/grafo_stradale/iternet.zip)(공식, CC BY 4.0) 2개. 특정 출입점을 고르거나 평균을 내지 않았다.
- **Castello di Lucignano**: [협회](https://www.chianticlassico.com/aziende/castello-di-lucignano/) 번지 누락, [공식 사이트](https://www.castellodilucignano.com/) 접속 실패. 동명 성 위치를 쓰지 않았다.
- **Poggio Niccolini**: [협회](https://www.chianticlassico.com/aziende/poggio-niccolini/) 및 [생산자](https://www.poggioniccolini.com/)에 좌표·번지 없음. **Innesto**: [공식 링크](https://www.innestowines.com/)에서 소개 자료 뷰어만 확인, 유통사 주소 제외. **Jurij Fiore & Figlie**: [카탈로그](https://www.chianticlassico.com/wp-content/uploads/2026/02/Chianti-Classico-Collection-2026-catalogo-web-1.pdf#page=70)의 [공식 사이트](https://www.jurijfiore.com/) DNS 실패. [2차 자료](https://www.gamberorossointernational.com/wines/wine-producer/jurij-fiore-e-figlia/)의 1/F는 공공 주소록과 일치하지 않았다. 미채택 사이트는 라이선스 미확인.

## 키안티 DOCG와 UGA

[Regione Toscana 원본 ZIP](https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip) (공식, 동봉 CC BY 4.0, SHA256 `824b2cafcabeeb1cb1d2a37f6b418c9092b877d71f9ad5561e9eec3cbe865c00`)의 `zo_vin_nom_zon_2026_05`에서 [CODREG 0000000049](https://www502.regione.toscana.it/geoscopio/servizi/wms/ZONE.htm)를 EPSG:3003 → 4326으로 변환했다. 제품의 `chianti-classico-boundary.geojson`과 Shapely equals가 참이고 대칭차 면적은 0이다. `sz_vin_2026_05` 10건은 Chianti 8건과 Valdarno di Sopra 2건으로 Chianti Classico UGA가 아니다.

기존 [MASAF 부속서 3](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/20089)·[행정 GIS](https://www502.regione.toscana.it/geoscopio/download/tematici/ambiti_amministrativi/ambiti_amministrativi.zip)(Regione Toscana, CC BY 4.0)는 제품 기록상 2026-10-22 확인, 이번에 재수입하지 않았다. Castellina, Gaiole, Radda, San Casciano, San Donato in Poggio는 규정과 공식 GIS로 만든 면이지 별도 UGA 원본 레이어가 아니다. 나머지 Castelnuovo Berardenga, Greve, Lamole, Montefioralle, Panzano, Vagliagli는 [협회 도식](https://www.chianticlassico.com/territorio/uga/)(공식, 재사용 조건 미확인) 기반 [근사면](chianti-uga-reference-report.json)이다. 촬영에는 DOCG와 GIS 5개를 우선하고 근사면 표기를 유지한다.

## 에트나

- [MASAF](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/17936), [협회 규정 제3조·부속서](https://thewinesofetna.com/wp-content/uploads/2023/03/DOC_ETNA___Disciplinare_28_02_23.pdf), [협회 설명](https://thewinesofetna.com/terroir/): 공식 문서·명칭 대조용. 도로·용암류·지적 도엽 등의 설명은 좌표가 아니다. [협회 발표](https://www.qualivita.it/wp-content/uploads/2022/11/CS_Consorzio-di-tutela-Vini-Etna-MappeContrade.pdf)의 지도 142개는 당시 규정 133개 외에 추가 후보 9개를 포함한다. 원 GIS를 공개 재배포할 허락은 확인하지 못했다.
- [Vorya](https://maps.etnadoc.vorya.it/)는 협회가 연결한 와인 관광 지도(© 2026 Consorzio)다. 와이너리·숙박·시음 핀을 Contrada 핀으로 쓰지 않았다. [기존 DOC 개요 PDF](https://wineinsicilycom.cdn-immedia.net/wp-content/uploads/2022/02/EXE_MAPPA_DOC_ETNA_IT.pdf)도 자유 이용 허락 미확인. 기존 근사 개요는 줌 11부터 숨긴다. 기존 [7면](etna-reference-import-report.json)·[11면](etna-pdf-reference-report.json)은 2차 자료, 라이선스 미지정이다. 18개 점은 같은 ID의 면 라벨이며 독립 검증 핀이 아니다.
- [SITR](https://www.sitr.regione.sicilia.it/geoportale/) (포털 CC BY 4.0, 개별 자료 조건은 별도): [etna](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=etna), [vino](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=vino), [contrade](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=contrade), [catasto](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=catasto) 검색에서 지질·통계·지적 WMS 등은 확인했지만 DOC나 Contrada 구획은 확인하지 못했다. [공원 구역](https://parcoetna.it/wp-content/uploads/2021/04/1511_DPRS-17-marzo-1987-Decreto-Istitutivo-Parco-Etna.pdf)은 보호구역, 지적도는 행정 필지라 대체 불가. [시칠리아 데이터 포털](https://dati.regione.sicilia.it/) API는 시간 초과로 미검증이다. 공원·포털 데이터는 라이선스 미확인, 사용 0건.

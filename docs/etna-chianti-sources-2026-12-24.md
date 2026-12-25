# 에트나·키안티 클라시코 지리 자료 확인 (2026-12-24)

[12월 17일 종합](etna-chianti-sources-2026-12-17.md)과 [12월 18일 생산자 대조](etna-producers-2026-12-18.md)에서 남은 공백을 `c75250c` 기준으로 다시 확인했다. 12월 24일에 생산자 주소점 1곳을, 12월 25일에 ARTEA 등록부의 명명 재배 구획 7곳을 추가했다. 추정해서 그린 경계는 없다. 아래 링크와 HTTP 상태는 2026-12-24에 확인했다.

| 자료 | 이전 → 현재 | 미확보 |
|---|---|---|
| 에트나 생산자 | 103 → 104/150 | 46곳 |
| 키안티 클라시코 생산자 | 310 → 310/315 | 5곳 |
| 에트나 DOC | 근사 개요 1개 유지(줌 11부터 숨김) | 법정 전체 경계 |
| 에트나 Contrada | 근사면·라벨 18쌍 유지 | 공식 경계 133개. 이 중 115개는 참고면도 없음 |
| 키안티 DOCG와 UGA | 공식 DOCG, GIS 기반 UGA 5개, 근사 6개 유지 | UGA 공식 벡터 6개 |
| 에트나 명명 밭 | 도형 0/11 유지 | 11곳 |
| 키안티 명명 밭 | 도형 22 → 29/35(근사면 18, 추정점 4, 등록부 구획 7) | 도형 없음 6곳 |

## 추가한 주소점

[ANNCSU Sicilia](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_SICI)(Agenzia delle Entrate / Istat, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))를 다시 내려받았다. ZIP의 SHA-256 `4ee847b484e70e78a22c1bcfd7141c62860e40f7dea7314fbd24fdbc37457363`은 12월 17일, 18일과 같다. [ANNCSU Toscana](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_TOSC)도 같은 이름의 `INDIR_TOSC_20261201.csv`다(ZIP SHA-256 `5c0be617946487700a9052d89301f1f42d2246820de76d879c07275149a059ac`). 판정 기준은 12월 18일과 같다.

| 생산자와 공식 사이트 | 주소 | 코무네 코드 | PROGRESSIVO_ACCESSO | METODO | 경도, 위도 |
|---|---|---|---:|---:|---|
| [Pennisi](https://www.vinipennisi.com/en) | Via Santa Caterina 13, Castiglione di Sicilia | C297 | 28784212 | 4 | 15.1214718, 37.882962 |

이전 조사는 화면 하단의 "Castiglione di Sicilia 95012"만 보고 보류했다. 같은 페이지의 schema.org `LocalBusiness` 주소에 `13 Via Santa Caterina`, `95012`, Castiglione di Sicilia가 있다. 화면 문구와 코무네, 우편번호가 같고 충돌하는 주소는 없다. 번지는 이 구조화 데이터에만 있다. C297의 VIA SANTA CATERINA 13은 접미사 없는 접근점 하나다. 동명의 CONTRADA SANTA CATERINA는 다른 도로명이다. 이 점은 사업장 주소이며 양조장 출입구나 밭이 아니다.

## 보류한 에트나 생산자 46곳

공식 사이트의 첫 화면과 연락처·법적 고지 페이지에서 본문, schema.org 주소, 지도 링크를 확인했다. 지도 링크의 좌표는 쓰지 않았다.

### 주소는 있으나 기준을 넘지 못한 곳

| 출처 | 보류 근거 |
|---|---|
| [Azienda Agricola Grasso Salvatore](https://thewinesofetna.com/producers/azienda-agricola-grasso-salvatore/) | 상업 자료는 [Montedolce](https://montedolceetna.it/)의 소유자를 Salvatore Grasso로 소개한다. Montedolce 사이트의 Via Rampante 3은 C297 접근점 28872797(Solicchiata)과 일치한다. 그러나 사이트와 협회 자료 어디에도 두 이름의 관계가 없다. 사이트의 P.IVA 05763530879는 [EU VIES](https://ec.europa.eu/taxation_customs/vies/)에서 조회되지 않아 법인명을 확인하지 못했다. |
| [Statella](https://www.famigliastatella.com/contatti/) | Via Gullotto Mariano 34에 접미사 없는 28813369와 접미사 36인 28813386이 있다. |
| [Santa Maria La Nave](https://www.santamarialanave.com/contatti/) | C351 Via Sebastiano Catania 137에 접미사 A, B, C, 1, 2, 3이 있다. |
| [Piano dei Daini](https://www.tenutebosco.com/contatti/) | H940 Via Ferdinando Magellano 8에 8/A가 함께 있다. |
| [Papa Maria](https://www.cuoredimarchesa.it/contatti/) | 본문은 Via Magenta 9, 지도 검색어는 Traversa I Magenta 9로 여전히 다르다. |
| [Oro d’Etna](https://orodetna.it/contatti/) | Via S. Giacomo 135는 양봉장, Via Rocca d’Api 88은 포도밭이라는 구분이 그대로다. |
| [Nicola Gumina](https://www.nicolagumina.it/it/contatti) | Via San Basilio 5는 시음실이다. 양조장 Contrada Piano Filici에는 번지가 없다. |
| [Tenuta Incarrozza](https://tenutaincarrozza.it/privacy-policy/) | Via Municipio 123은 등기 주소다. 사업장 C.da Incarrozza는 `s.n.`이다. |
| [Berdivino](https://tenuteballasanti.it/) | Tenute Ballasanti와의 관계를 생산자 자료에서 확인하지 못했다. |
| [Tenute Orestiadi](https://tenuteorestiadi.it/contatti/) | 에트나 사업장 La Gelsomina의 Via San Giovanni Bosco에 번지가 없다. |
| [Distilleria Giovi](https://www.distilleriagiovi.it/contattaci/) | Via Valdina 30과 등록부의 Via Andrea Valdina는 도로명이 다르다. |
| [Cottanera](https://cottanera.it/) | Strada Provinciale 89는 번지로 확인되지 않는다. Messina 주소는 마케팅 사무실이다. |
| [Patrì](https://www.cantinepatri.it/), [Firriato](https://firriato.it/contatti/), [Tenuta Vinca](https://www.tenutetozzi.it/contatti/), [Madaudo](https://camporewine.it/contatti/) | 에트나 사업장에 번지가 없다. 번지가 있는 주소는 Riesi, Paceco, Palermo, Messina에 있다. |
| [Idda](http://www.idda.it/), [Tenuta Benedetta](https://www.tenutabenedetta.it/it/contatti/), [Giovanni Rosso](https://www.giovannirosso.com/it/dove-siamo-contatti/) | 번지가 있는 주소는 Piemonte와 Toscana에 있다. |
| [Sciare dell’Alba](https://vinielisabettaabrami.it/privacy-policy/) | HTTP/1.1로는 열린다. 현재 공개된 주소는 Brescia 지역뿐이다. |

### 번지가 없는 곳

| 출처 | 확인한 범위 |
|---|---|
| [Gulfi](https://www.gulfi.it/it/contatti) | C.da Patrìa, Chiaramonte Gulfi(Ragusa)다. 생산자가 GPS(37° 4′ 1.65″, 14° 40′ 45.63″)를 공개하지만 주소 대조 기준의 대상이 아니고 에트나 밖의 본사다. |
| [Terre di Giurfo](https://www.terredigiurfo.it/), [Masseria del Pino](https://www.masseriadelpino.it/), [Neri](https://www.neriagricola.com/page/contatti) | 모두 `s.n.c.`다. |
| [Tenuta Bastonaca](https://www.tenutabastonaca.it/contatti/), [Palmento Carranco](https://www.palmentocarranco.com/note-legali/), [Monteleone](https://www.monteleonetna.com/contatti-2/), [Ayunta](https://www.ayunta.it/) | Contrada 이름만 있다. |
| [Azienda Agricola Siciliano](https://www.vinisiciliano.it/), [Settesoli](https://www.cantinesettesoli.it/privacy-policy/) | 이전에 확인한 SS120, SS115는 국도 번호다. Settesoli는 `n. snc`로 명시한다. |
| [Antichi Vini di Sicilia](https://antichivinidisicilia.it/contatti/), [Cantine Don Saro](https://www.cantinedonsaro.com/), [Terrazze dell’Etna](https://www.terrazzedelletna.it/contatti/), [Federico Curtaz](https://federicocurtaz.it/), [Cantina Battiati](https://www.facebook.com/cantinabattiati/) | 번지를 새로 확인하지 못했다. Terrazze의 연락처는 스크립트만 반환한다. Battiati의 Facebook 페이지는 이번에 다시 조회하지 않았다. |

### 공식 사이트가 없거나 열리지 않는 곳

- [Etna Barrus](https://www.etnabarrus.com/)는 HTTP 500이다. [Judeka](https://www.judeka.com/)는 403과 WordPress 설치 화면, [GL](https://cantinalisciandrello.com/)은 만료 도메인 안내다.
- Terre di Nuna, Alfio Cosentino, Francica Nava di Bondifè, Natura Divina, Stagnitta, Le Fonti, Spuches, Palmento di Levante의 협회 페이지에는 협회 주소만 있다. 웹 검색에서도 생산자 공식 사이트를 찾지 못했다. `spuches.com`은 도메인 대기 페이지다.

## 보류한 키안티 클라시코 생산자 5곳

| 생산자 | 보류 근거 |
|---|---|
| [L’Acero](https://lacerowine.it/recapiti/) | H153 Via Roma 11에 접근점 24398455, 31372937, 31372938, 31372939가 `SPECIFICITA` 1~4로 나뉜다. |
| [Castello di Lucignano](https://www.chianticlassico.com/aziende/castello-di-lucignano/) | 협회 페이지에 번지가 없다. 생산자 사이트의 HTTPS는 자체 서명 인증서이고 HTTP는 내용 없는 657바이트 페이지다. |
| [Poggio Niccolini](https://poggioniccolini.com/) | 사이트에 P.IVA만 있다. 검색에 나온 Via di Campoli 140은 상업 디렉터리에만 있어 쓰지 않았다. |
| [Innesto](https://www.innestowines.com/) | 생산자 도메인은 소개서 뷰어로만 연결된다. |
| [Jurij Fiore & Figlie](https://www.jurijfiore.com/) | DNS 조회에 실패한다. E169의 Lamole 1번지 접미사 문제도 그대로다. |

## 공식 경계 자료

| 조회처 | 결과 | 이용 조건과 판단 |
|---|---|---|
| [Geoscopio 와인 구역 ZIP](https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip) | 200. 2026-05-18 수정본, 24,008,298바이트. 목록에 `sz_vin_2026_05`와 `zo_vin_*_2026_05`가 있다. | `licenza_ccby_40.pdf` 동봉. [12월 17일](chianti-sources-2026-12-17.md)에 대조한 5월판과 파일명이 같다. 그때 확인한 하위 구역 10건에 Chianti Classico UGA가 없었다. 이번에는 ZIP 목록만 읽었다. |
| 토스카나 공개 데이터 [chianti classico](https://dati.toscana.it/api/3/action/package_search?q=%22chianti%20classico%22), [uga](https://dati.toscana.it/api/3/action/package_search?q=uga) | 200, 각각 0건 | 해당 없음 |
| [ARTEA Vigneti 2025](https://dati.toscana.it/dataset/vigneti-regione-toscana) | 200. 2026-02-26 갱신 | Creative Commons Attribution(버전 미표기). 아래 참조 |
| [키안티 협회 UGA](https://www.chianticlassico.com/territorio/uga/) | 200. GIS 파일 없음 | [이용 조건](https://www.chianticlassico.com/legal/termini-e-condizioni/)이 서면 동의 없는 전체·부분 복제와 배포를 금지한다. |
| [SITR 서비스 목록](https://map.sitr.regione.sicilia.it/gis/rest/services?f=pjson) | 200. `catasto`, `igm`, `tematismi`, `piani_regolatori`, `piani_paesaggistici`에 와인 경계 레이어 없음 | [포털 자료는 CC BY 4.0](https://www.sitr.regione.sicilia.it/licenza-duso/)이지만 대상 레이어가 없다. |
| SITR 메타데이터 [vigneti](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=vigneti), [vino](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=vino), [viticoltura](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=viticoltura), [contrade](https://www.sitr.regione.sicilia.it/geoportale/rest/find/document?f=pjson&searchText=contrade) | 200. 0, 2, 5, 7건 | 품종 통계, 재배지, 기후 지수, IGM 지명과 수문 자료 등이다. DOC나 Contrada 구획이 아니다. |
| [시칠리아 데이터 포털](https://dati.regione.sicilia.it/) | 연결 시간 초과(15초) | 자료 유무와 이용 조건 미확인. 0건으로 세지 않았다. |
| [dati.gov.it](https://www.dati.gov.it/opendata/api/3/action/package_search?q=%22doc%20etna%22) | 200. `"doc etna"`, `contrade etna`, `vigneti sicilia` 0건 | 해당 없음 |
| [RNDT](https://geodati.gov.it/geoportal-catalog/opensearch?q=%22DOCG%22&num=50&f=json) | 200. 와인 구역은 Veneto, Piemonte, Lazio, Toscana, Lombardia, Abruzzo 자료 | 시칠리아 와인 구역 없음 |
| MASAF [Etna](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/17936), [Chianti Classico](https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/20089) | 200. 규정 문서 | GIS 파일 없음. `dati.masaf.gov.it`은 DNS가 없다. |
| [AGEA](https://www.agea.gov.it/) | 403 | 자료 유무와 이용 조건 미확인 |
| [에트나 협회](https://thewinesofetna.com/terroir/), [Vorya](https://maps.etnadoc.vorya.it/) | 200. 내려받을 GIS 파일 링크 없음. Vorya는 와이너리 지도다. | 원본 경계의 재배포 허락 미확인 |
| ArcGIS Online [Italy All DOCs Only](https://services3.arcgis.com/zCP8awMDaPJcJGsm/arcgis/rest/services/Italy_All_DOCs_Only/FeatureServer?f=json), [Chianti Classico UGAs and Communes](https://www.arcgis.com/sharing/rest/search?q=chianti%20classico%20uga&num=50&f=json) | 200. 둘 다 `gvanwagnersomm` 게시 | 개인 게시물이고 UGA 자료의 `licenseInfo`가 비어 있다. 공식 자료가 아니므로 쓰지 않았다. |

ANNCSU는 도로명과 주소점 자료여서 밭이나 원산지 경계를 제공하지 않는다.

## ARTEA의 명명 재배 구획 7곳

[12월 17일 조사](italy-vineyards-2026-12-17.md)는 `Vigneti2025`의 속성표만 읽었다. 이번에는 전체 ZIP(27,436,152바이트, SHA-256 `7d7c1413af52157f6c08f5a8da497c9097012bdf65390e733fa312d523800e3e`)을 받아 도형을 EPSG:3003에서 검사했다. 아래 7곳의 도형은 모두 유효하고 서로 겹치지 않는다. 면적은 `Sup_mq` 합계와 구획당 1m² 안팎으로 같고, `DataFineVa`는 모든 행에서 9999년이다. 중심은 EPSG:4326이다.

| 명명 밭 | `ToponimoMe` | `objectid` | 면적(m²) | 중심(경도, 위도) |
|---|---|---|---:|---|
| Fontodi Vigna del Sorbo | Vigna del Sorbo (NTU) | 22800, 22837, 22875~22878 | 87,372 | 11.30217, 43.53087 |
| Fontodi Terrazze San Leolino | Vigna terrazze di San Leolino (T) | 22814~22819 | 53,601 | 11.30990, 43.53179 |
| Meleto Vigna Casi | Vigna Casi (T) | 32488, 32489, 32502, 32523 | 167,236 | 11.40803, 43.47311 |
| Meleto Vigna Trebbio | Vigna il Trebbio (T) | 32494, 32495, 32524 | 98,038 | 11.43809, 43.45682 |
| Meleto Vigna Poggiarso | Vigna Poggiarso (T) | 32496, 32497, 32510, 32515, 32517, 32528 | 186,650 | 11.39047, 43.46489 |
| Meleto Vigna San Piero | Vigna San Piero (T) | 32486, 32493, 32503, 32516 | 101,984 | 11.42071, 43.46104 |
| Meleto Vigna Parabuio | Vigna Parabuio (T) | 32509 | 27,400 | 11.41583, 43.47401 |

이 도형은 추정 경계가 아니라 주 등록부의 재배 구획이다. 등록부에는 생산자명이 없다. 이름, 코무네, 같은 사업체 식별값, 생산자와의 거리로 연결했다. 품종도 와인 설명과 일부 다르므로 "특정 와인에 쓰는 밭"이나 소유 경계가 아니라 "같은 이름으로 등록된 재배 구획"으로 설명한다.

### 반영 (2026-12-25)

- **도형**: `scripts/build_artea_named_vineyards.py`가 위 SHA-256의 ZIP에서 `objectid`별 행을 읽는다. 해당 코무네에서 같은 이름을 가진 행 전체가 표의 목록과 일치해야 한다. 맞닿은 구획만 합치고 EPSG:4326으로 변환해 밭마다 MultiPolygon 하나로 저장한다. 단순화하지 않았다. EPSG:3003으로 되돌렸을 때 경계 차이는 1cm 미만, 면적 차이는 1m² 미만이다. PROJ의 좌표계 변환 정확도는 4m로 표시된다.
- **콘텐츠**: `us-vineyard-geography.geojson`에 `register-it-vineyard-*` 7개를 추가하고 `us-vineyards.json`의 `geometry_ids`를 연결했다. 위치를 확인하지 않았다는 기존 `note`는 7곳에서 뺐다.
- **서버 규칙**: `loadVineyardGeography`가 `location_method: official-register`를 받는다. 키안티 클라시코, `source: official`, 위 ARTEA 데이터셋 URL, `license: CC BY`, `approx: false`, 등록 이름, `objectid`, 자료 판을 모두 요구한다. 오차값이 있거나 점이거나 고리가 잘못된 도형은 거부한다. `map-registration` 근사 도형과 다른 산지의 규칙은 그대로다.
- **화면**: 상세 패널이 6개 언어로 "같은 이름으로 등록된 재배 구획"이라고 설명하고 ARTEA 출처를 표시한다. `≈`와 점선은 근사 도형에만 붙는다.
- **타일**: `go run ./cmd/pipeline vineyards`로 만든 `vineyards.pmtiles`는 6,808,723바이트, 2,992타일이다. 이전 콘텐츠로 만든 타일과 비교하면 이 7곳 주변의 10타일만 다르다. 파일은 git에 없고 배포 때 만들지도 않는다. 운영은 R2의 `current/vineyards.pmtiles`를 쓰므로 승인 후 `deploy/upload-r2.sh --current vineyards.pmtiles`로 올려야 지도에 보인다. 이 작업에서는 올리지 않았다.

### 남은 공백

키안티 명명 밭에서 도형이 없는 6곳은 Ricasoli Roncicone와 CeniPrimo, Meleto의 Vigna Meleto와 Vigna Cerreta, Fèlsina Pozzi와 Casale다. Greve, Gaiole, Castelnuovo Berardenga의 등록 이름에서 일치하는 구획을 찾지 못했다. 에트나 명명 밭 11곳에 해당하는 시칠리아 등록부 공개 자료도 찾지 못했다.

# 바롤로·바르바레스코 MGA 경계 — 공개 라이선스 조사 (2026-12-13)

조사일: 2026-12-13. 이 문서는 출처와 라이선스만 기록한다. 지도 데이터, `web/public/data/piemonte-mga.geojson`, PMTiles, 화면 출처 문구, 생산자 데이터는 바꾸지 않았다. 포도밭 필지 레이어는 다시 넣지 않는다.

## 결정

**MGA 경계 폴리곤을 공개 재배포할 수 있는 라이선스는 확인되지 않았다.** 그래서 경계 재구축, 현재 폴리곤 교체, 출처 문구 수정, MGA별 지형 통계, 코뮌·MGA SEO 페이지는 하지 않는다.

확인된 공개 폴리곤은 두 종류다.

- Regione Piemonte의 DOC/DOCG **생산구역** 한 면씩 (바롤로 1개, 바르바레스코 1개). 이미 산지 경계로 쓰고 있으며 MGA가 아니다.
- Agenzia delle Entrate와 Regione Piemonte의 **지적 필지**. MGA 멤버십 목록과 합법적으로 녹여 내기 전에는 MGA 경계가 아니고, 필지 레이어로 다시 올리지 않는다.

현재 운영 지도의 MGA 170+66면은 Consorzio·OIKOS 공개 GIS에서 온 참고 경계이며 라이선스는 `not-specified` 그대로다. 이 조사는 그 사용을 소급해서 허가한 것이 아니다.

## 지금 서비스에 있는 것

| 항목 | 상태 |
|---|---|
| 바롤로 MGA | 원본 조각 186개 → 이름 단위 170개. 코뮌 멘션 11개는 벡터 없음 |
| 바르바레스코 MGA | 원본 조각 75개 → 이름 단위 66개 |
| 기록 | `docs/piemonte-mga-import-report.json` (`license: not-specified`, 조회 2026-10-22) |
| 생성 | `scripts/build_piemonte_mga.py`. 공개 열람을 오픈 라이선스로 바꾸지 말라고 적혀 있다 |
| 화면 | `web/src/regions.ts`의 `piemonte-mga`. 타일은 `/tiles/italy-geography/piemonte-mga/{z}/{x}/{y}.mvt` |
| 출처 문구 | Consorzio · OIKOS public GIS, 그리고 Regione Piemonte BDTRE × DOCG 맥락(CC BY 4.0). MGA 면 자체의 라이선스는 CC BY가 아니다 |
| 생산자 | 요청에 적힌 현황: 바롤로 47, 바르바레스코 146. 이번 조사에서 다시 세지 않았다 |
| 필지 | 2026-10-22 사용자 요청으로 일반 재배 구역·Vigna·필지를 제거. `docs/piemonte-vineyard-removal-report.json` |

지도가 읽는 파일은 데이터 디렉터리의 `geography/piemonte-mga.pmtiles`다 (`internal/server/geography.go`). GeoJSON만 저장소에서 바꿔도 타일은 바뀌지 않는다. 2026-12-13에 읽은 공개 `GET /api/version`은 `data_version` `20261210-1059-lr-basin-aoc12`, `commit` `5bdcba751d30718776d298777fa75ef5d9b03be6`이다.

## 1. 규격서와 관보 — 이름과 경계 문장·필지 번호. 폴리곤 파일은 아니다

이탈리아 저작권법(L. 633/1941) 제5조: 이 법의 규정은 이탈리아와 외국의 국가 및 공공 행정청 **공식 문서의 텍스트**에는 적용되지 않는다.

- 조문: [Gazzetta, art. 5, L. 22 aprile 1941, n. 633](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.codiceRedazionale=041U0633&art.dataPubblicazioneGazzetta=1941-07-16&art.flagTipoArticolo=0&art.idArticolo=5&art.idGruppo=1&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.progressivo=0&art.versione=1)
- 이 조항이 면하는 것은 공식 텍스트다. 제3자가 그린 지도, 출판사 그래픽, 편집된 데이터베이스, 주석에는 미치지 않는다.

### 바르바레스코 — 문장으로 된 둘레

[DM 21 febbraio 2007, GU n. 51 del 02-03-2007 (07A01904)](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.codiceRedazionale=07A01904&atto.dataPubblicazioneGazzetta=2007-03-02&elenco30giorni=false)의 본문을 2026-12-13에 읽었다.

- 제1조는 MGA 경계를 규격서 말미 별첨으로 정의한다.
- 제7조는 MGA 이름을 열거한다. 이 본문의 목록에는 Ronchi가 없다. Roncaglie, Roncagliette는 있다.
- 별첨은 MGA마다 「comprensa nei fogli di mappa… Confina sul lato…」 형식이다. 도로, 개울, 마을 경계, 일부 경계 필지 번호로 둘레를 말한다. 필지 소속 목록도 아니고 좌표 폴리곤도 아니다.
- 예: Albesani는 Neive 지도 시트 9·10, 서쪽은 Gallina와 도 도로, 북쪽은 지방 도로와 필지 319까지. Asili는 「linea, non identificata sul posto」(현장에서 확인되지 않는 선)로 이웃 MGA의 필지를 가른다.

후속 수정 [DM 16 aprile 2010, GU n. 95 del 24-04-2010 (10A04835)](https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.codiceRedazionale=10A04835&atto.dataPubblicazioneGazzetta=2010-04-24&elenco30giorni=false)의 제목만 확인했다. 본문에서 Ronchi 추가 여부를 다시 읽지는 않았다. 2007년 별첨이 이미 문장 경계라는 결론을 바꾸지 않는다.

### 바롤로 — 생산구역은 문장, MGA 별첨은 이번 조사에서 폴리곤으로 열리지 않음

- [DM 30 settembre 2010, GU n. 241 del 14-10-2010 (10A12135)](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticolo?art.codiceRedazionale=10A12135&art.dataPubblicazioneGazzetta=2010-10-14&art.flagTipoArticolo=2&art.idArticolo=3&art.idGruppo=0&art.idSottoArticolo=1&art.idSottoArticolo1=10&art.progressivo=0&art.versione=1) 제3조는 바롤로 **생산구역**을 도로·등고선·코뮌 경계의 문장으로 적는다. MGA 필지 목록이 아니다. 이 구역의 공개 폴리곤은 아래 2번 데이터셋이다.
- [DM 26 novembre 2010 (10A14778), GU n. 293 del 16-12-2010, Suppl. Ordinario n. 279](https://www.gazzettaufficiale.it/eli/id/2010/12/16/10A14778/sg)는 2010-09-30 규격서 제8조와 MGA 별첨을 통째로 바꾼다고 선언한다. 2026-12-13에 연 ELI 페이지에는 법령 제목과 보충서 번호만 있고, 필지 표는 없었다.

[Atlante delle MGA, 출처와 방법](https://atlantemga.it/en/fonti/)은 이 별첨이 94개 시트, 21,338필지를 MGA별로 열거하고, 그 번호를 지역 개방 지적에 붙여 면을 만들었다고 적는다. **21,338은 이번 조사에서 관보 원문으로 다시 세지 않은 2차 수치다.** 별첨 원문 텍스트를 확보·해시하기 전에는 그 목록을 재구축 입력으로 확정하지 않는다.

## 2. Regione Piemonte DOC/DOCG 생산구역 — CC BY 4.0, MGA 없음

레코드 `r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67`.

- 메타데이터 XML (조회 2026-12-13, `gmd:dateStamp` 2026-10-27, 개정일 2026-10-20): [GeoNetwork API](https://www.geoportale.piemonte.it/geonetwork/srv/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67/formatters/xml)
- 이용 조건: `https://creativecommons.org/licenses/by/4.0/deed.it`
- 접근: `no limitations to public access`
- 다운로드: [aree_produzione_vini.zip](https://www.datigeo-piem-download.it/direct/Geoportale/RegionePiemonte/AGRICOLTURA/Aree_vini_DOC_DOCG/aree_produzione_vini.zip)
- WMS GetCapabilities: [agrigeo WMS](https://geoservices.csi.it/ms/wms/agrigeo/rp-01/agrigeowms/wms_areevinidowms?service=wms&request=GetCapabilities)
- 계보: 규격서의 생산구역 기술을 정사영상·CTR·코뮌 경계·지적 시트·필지를 참고해 디지타이징하고, 보호협회 검수를 반영했다. 축척 1:10,000, 위치 정확도 메타데이터 1.0 m.

2026-12-13에 받은 zip (서버 `Last-Modified: Fri, 23 Oct 2026 08:18:05 GMT`, SHA256 `0e0def4feb6f5ed92abbd5905754520dc6b189f9a20b49c662ff84a52d9c4e16`)의 DBF는 64행, 필드 `id`, `tipo`, `codice`, `denominazi`, `flg_coll`이다. `Barolo`(`DOC_07`, DOCG)와 `Barbaresco`(`DOC_03`, DOCG)는 각 1행이다. MGA 이름 필드는 없다.

2026-10-22 반입 기록(`docs/piemonte-boundaries-import-report.json`)의 zip SHA256은 `1289c6e2b3508b59496ea97c5bc2d02d1110ba8a4afd99012e652757b974ed5a`다. 이번 파일과 다르다. 저장소의 산지 경계 파일은 교체하지 않았다. 그 기록의 한계 문장(생산구역이며 MGA가 아님)은 이번 스키마와 같다.

CC BY 4.0로 이 폴리곤을 쓸 때는 Regione Piemonte — Direzione Agricoltura e Cibo를 밝히고, 고쳤으면 고친 사실을 밝히며, 라이선스 링크를 남긴다. 이 데이터로 MGA 면을 만들 수는 없다.

## 3. 지적 — 필지 기하학은 CC BY 4.0. MGA 경계 데이터셋은 아니다

### Agenzia delle Entrate

2026-12-13에 연 공식 안내의 이용 문장은 같다. 대량 다운로드와 WFS 모두 **CC-BY 4.0**. 이용 시 데이터의 주체(titolarità)인 Agenzia delle Entrate를 밝혀야 한다. 기관은 이용으로 생긴 손해에 책임지지 않는다고 적는다.

- [Download massivo cartografia catastale](https://www.agenziaentrate.gov.it/portale/download-massivo-cartografia-catastale) — 전국·주 단위 ZIP, 코뮌별 GML, 반기 갱신. Trento·Bolzano 자치구는 제외.
- [Cartografia catastale WFS](https://www.agenziaentrate.gov.it/portale/cartografia-catastale-wfs) — `https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/owfs01.php`
- 같은 날 GetCapabilities 2.0.0의 `ows:Fees` 값은 `CC BY 4.0`, `ows:AccessConstraints`는 `altri vincoli`, 제공자는 Agenzia delle Entrate. 라이선스 URL은 capabilities 본문에 없었다. 사람용 페이지의 CC-BY 4.0 문장을 따른다.
- 2020-09-24 보도자료는 이전보다 넓은 이용(통합, 배포, 상업적 이용)을 출처 표시 조건으로 연다고 말한다: [comunicato 24 settembre 2020](https://www.agenziaentrate.gov.it/portale/-/cs-24-settembre-2020).

CC BY 4.0는 필지 기하학을 합치고 파생물로 배포하는 것을 막지 않는다. 조건은 출처, 변경 표시, 라이선스 연결이다. 공유동일조건(SA)은 아니다.

이 라이선스는 **필지**에 대한 것이다. 2010년 관보의 필지 번호와 2026년 지적 식별자가 같다는 뜻은 아니다. 분할·합병 승계표는 이 페이지들에 없다.

`docs/piemonte-vigna-import-report.json`(2026-10-22)이 같은 WFS capabilities를 CC-BY-4.0 근거로 적은 것은 필지 기하학에 대해서는 이번 재확인과 맞다. 그 파일은 제거된 Vigna 조사 기록이며 현재 서비스 범위가 아니다.

### Regione Piemonte 모자이크

레코드 `r_piemon:cbe5c370-c48e-486a-a9e7-1d89c4b0971f`.

- 메타데이터 (조회 2026-12-13, `gmd:dateStamp` 2026-11-06): [GeoNetwork](https://www.geoportale.piemonte.it/geonetwork/srv/api/records/r_piemon:cbe5c370-c48e-486a-a9e7-1d89c4b0971f)
- 이용 조건: `https://creativecommons.org/licenses/by/4.0/deed.it`
- 설명: [IGR, Mosaicatura catastale di riferimento regionale](https://igr.piemonte.it/servizi/mosaicatura-catastale-riferimento-regionale)

공식 설명이 정한 한계:

- 법적 효력이 있는 지적도가 아니다. 계획·인허가용 지도 참고본이다.
- SigmaTer로 받은 AdE 데이터를 원본 설치도·정사영상에 맞춰 러버시팅하고, 시트 경계의 겹침과 구멍을 자동으로 자른 뒤, 빈 조각을 가장 가까운 필지에 붙인다. 시트 가장자리 형상 오차가 생길 수 있다.
- IGR 표의 최근 대규모 갱신: 2026-01-13, 기준 지적 2025년 8월.

Atlante가 MGA 면을 만들 때 쓴 「개방 지역 지적」은 이 모자이크다. 그 결과 면은 2010년 법적 경계의 사본이 아니라, 이후 지적과 가장자리 보정이 섞인 가공본이다. Atlante도 자기 지도에 법적 효력이 없다고 적는다.

필지 폴리곤을 지도 레이어로 다시 추가하는 것은 이번 결정의 범위 밖이고, 2026-10-22 제거 결정을 되돌리는 일이다.

## 4. 이미 그려진 MGA 지도 — 재배포 라이선스 없음

### Consorzio · OIKOS (현재 데이터)

- 뷰어: [gis.oikosweb.com/consorziotutela](https://gis.oikosweb.com/gisweb/consorziotutela/)
- 바롤로: `https://map.portalecomuni.net/mapguide/wgis/ddd.html?Cfg=ConsorzioBaroloAccessolibero`
- 바르바레스코: `https://map.portalecomuni.net/mapguide/wgis/ddd.html?Cfg=ConsorzioBarbarescoAccessolibero`
- 2026-12-13에 본 포털 문구는 열람 안내뿐이다. 오픈 라이선스, CC 표시, 재배포 허용은 없다.
- Oikos의 Carto@Web 안내([oikosweb.com](https://www.oikosweb.com/software/cartoweb/))는 소프트웨어가 MapGuide 기반이라는 설명이고, 협회 벡터의 라이선스가 아니다. 다른 Oikos 페이지의 「All Rights Reserved」는 그 소프트웨어 페이지의 저작권 표시다. 협회 벡터에 CC 라이선스를 부여하지 않는다.
- 기존 반입 기록의 `use_scope`를 유지한다. 공개 뷰어는 재배포 허가가 아니다.

### Atlante delle MGA

[atlantemga.it/en/fonti](https://atlantemga.it/en/fonti/) (영문)와 [atlantemga.it/fonti](https://atlantemga.it/fonti/) (이탈리아어), 2026-12-13.

- 바롤로: 관보 필지 목록 + 지역 개방 지적의 결합. 결과 면은 가공이며 법적 효력 없음.
- 바르바레스코: 별첨은 문장 경계이고, **현재 필지는 공식 MGA 지도에 따라 배정**한다고 적는다.
- 확인용으로만 본 자료, 모두 권리 보유: [바롤로 공식 MeGA 지도, Alessandro Masnaghetti Editore © 2011](https://atlantemga.it/en/fonti/), [바르바레스코 공식 MeGA 지도 © 2011](https://atlantemga.it/en/fonti/), [협회 WebGIS](https://atlantemga.it/en/fonti/). Atlante는 이것을 베끼거나 트레이스하지 않았다고 구분한다.
- Atlante 페이지는 입력 데이터의 CC BY 4.0을 밝힌다. **Atlante가 만든 MGA 폴리곤 자체에 CC 또는 다른 오픈 라이선스를 부여한다는 문장은 없다.** 그 면을 가져오지 않는다.

### CruMaps

[crumaps.it/barolo](https://crumaps.it/barolo/)는 경계를 Consorzio 공식 지도(Alessandro Masnaghetti)에서 디지타이징했다고 적고, 건물 기준으로 지오레퍼런싱했으며 경계에서 약 10 m까지 어긋날 수 있다고 한다. 지적·토지이용·적합 필지는 Regione Piemonte CC BY 4.0, 필지 조회는 AdE WFS CC BY 4.0라고 구분한다. **MGA 선은 권리 보유 지도의 트레이스다.** 재배포 출처로 쓰지 않는다.

## 왜 재구축으로 넘어가지 않는가

바롤로에 대해 남아 있는 합법적 재료는 「공식 별첨의 필지 번호」와 「CC BY 4.0 필지 기하학」이다. 아래가 끝나기 전에는 그 재료가 MGA 폴리곤 출처로 확정되지 않는다.

1. Suppl. Ordinario n. 279의 필지 표를 공식 텍스트로 확보하고, 해시와 함께 재현 가능한 목록으로 만든다. Atlante의 21,338이라는 숫자를 목록 대신 쓰지 않는다.
2. 2010년 식별자와 쓸 지적 시점 사이의 승계를, 공개된 대응표로 증명하거나, 대응되지 않는 번호를 빠짐으로 남긴다. 후계 필지를 추정해서 메우지 않는다.
3. 지역 모자이크를 쓰면, 가장자리 보정 때문에 법적 경계가 아니라고 출처에 적는다. AdE 원본을 쓰면 titolarità와 CC BY 4.0, 변경 사실을 적는다.
4. 녹인 결과는 MGA 참고 면이다. 필지 레이어를 서비스에 다시 넣지 않는다.

바르바레스코는 1번이 성립하지 않는다. 별첨은 문장이다. 문장을 오늘의 도로·개울·필지에 옮기는 일은 새로운 해석이고, 공식 지도에 필지를 배정하는 일은 그 지도의 기하학을 옮기는 일이다. 후자는 확인된 오픈 라이선스가 없다.

Regione Piemonte 카탈로그에서 MGA 또는 추가 지리 명칭 폴리곤 데이터셋은 찾지 못했다. 검색된 와인 면 데이터는 위의 DOC/DOCG 생산구역이다.

## 나중에 폴리곤이 확정되면 필요한 데이터 버전

지금은 하지 않는다. S3와 배포 스크립트는 실행하지 않았다.

지도 타일을 바꾸려면 코드 배포만으로는 부족하다.

1. 확정된 입력으로 `web/public/data/piemonte-mga.geojson`과 출처 속성을 다시 만든다. 라이선스 값을 `not-specified`에서 입력에 맞게 바꾸고, 화면 `attribution`도 그 입력(AdE titolarità, 사용한 경우 Regione 모자이크, 관보 별첨)으로 맞춘다. Consorzio GIS를 CC BY로 다시 붙이지 않는다.
2. 로컬에서만 `go run ./cmd/pipeline geography -src web/public/data/piemonte-mga.geojson -out .data/build/geography/piemonte-mga.pmtiles` (README의 이탈리아 지리 구분 벡터 타일). 줌 7–14. 아카이브가 없으면 타일은 404이고 GeoJSON으로 자동 대체되지 않는다.
3. 운영 반영은 깨끗한 `master`에서, 별도 배포 승인을 받은 뒤, 그 시점의 `/api/version` `data_version`을 복제하고 `geography/piemonte-mga.pmtiles`만 교체하는 새 데이터 버전이다. 2026-12-13 기준 운영 버전은 `20261210-1059-lr-basin-aoc12`이다. 다른 파이프라인 산출물을 함께 올리지 않는다. `deploy/upload-data.sh`는 브랜치 검사가 없으므로 실행 전에 `git branch --show-current`가 `master`인지 확인한다.

바르바레스코 출처가 계속 비어 있으면 바롤로만 바꾸는 부분 교체도 같은 타일 아카이브를 새로 올려야 한다. 그때 바르바레스코 면을 라이선스 없는 GIS에서 남겨 둘지 뺄지는 별도 결정이다. 이번 변경은 둘 다 하지 않는다.

## 하지 않은 일

- MGA 폴리곤 재구축, 면적 비교, 데이터 교체, 출처 문구 수정
- DEM으로 MGA별 고도·경사·향 계산
- 바롤로 11개 코뮌과 MGA의 SEO 페이지
- 필지 레이어 복원
- S3 업로드, 운영 배포, `terraform`

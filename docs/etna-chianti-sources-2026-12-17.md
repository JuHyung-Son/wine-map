# 에트나·키안티 클라시코 지리 자료 확인 (2026-12-17)

[12월 15일 조사](etna-chianti-sources-2026-12-15.md) 이후 `2cce055` 기준으로 에트나 생산자 주소점 6개를 추가했다. 좌표는 [ANNCSU Sicilia](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_SICI)의 공개 주소점이다(Agenzia delle Entrate / Istat, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). 생산자 연락처를 확인하는 용도다. 양조장 입구나 밭으로 해석하지 않는다.

| 자료와 확인 근거 | 이전 → 현재 | 미확보 |
|---|---|---|
| [에트나 생산자](etna-producers-2026-12-17.md) | 92 → 98/150 | 52곳 |
| [에트나 DOC와 Contrada](etna-boundaries-2026-12-17.md) | 개요 1개와 근사면·라벨 18쌍 유지 | DOC 법정 전체 경계, Contrada 공식 경계 133개. 이 중 115개는 참고면도 없음 |
| [키안티 생산자와 UGA](chianti-sources-2026-12-17.md) | 310/315, 공식 DOCG와 GIS 기반 UGA 5개·근사 6개 유지 | 생산자 5곳, UGA 공식 벡터 6개 |
| [명명 밭](italy-vineyards-2026-12-17.md) | 에트나 0/11, 키안티 참고면 18/35 유지 | 에트나 11곳, 키안티 17곳(점만 4곳, 도형 없음 13곳) |

## EU와 이탈리아 전국 자료

- [EU eAmbrosia API](https://webgate.ec.europa.eu/eambrosia-api/api/geographical-indications)에서 Etna `EUGI00000005523`과 Chianti Classico `EUGI00000003623`의 등록 정보와 문서 참조를 확인했다. 두 레코드에 경계 좌표가 없다. 등록 정보 대조용으로만 사용했다.
- Candiago 외의 [Wine PDO map](https://springernature.figshare.com/articles/dataset/Wine_PDO_map/19312094)은 [CC0](https://api.figshare.com/v2/articles/19312094)다. [논문 Step 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC9276794/)에 따르면 생산을 허용한 코무네의 행정 경계를 합친 연구 자료다. 법정 DOC 외곽이나 UGA 대신 쓰지 않았다. GeoPackage 다운로드는 시간 초과로 완전성을 확인하지 못했다.
- 이탈리아 [RNDT](https://geodati.gov.it/geoportal-catalog/opensearch?q=%22Etna%22&num=10&f=json)에서 `Etna`, `Chianti`, `Contrade`, `vitivinicole`를 각각 큰따옴표로 검색했다. 역사 지도·지질도, 지적도·광역 행정 자료 등이 나왔다. [포도주 구역 WMS 두 건](https://geodati.gov.it/geoportal-catalog/opensearch?q=%22vitivinicole%22&f=json)은 Abruzzo 자료다. [MASE 국가 지오포털](https://gn.mase.gov.it/portale/servizio-di-ricerca-csw)의 [목록 검색](https://www.pcn.minambiente.it/geoportal/rest/find/document?searchText=Etna&f=pjson)에서는 네 검색어 모두 결과가 없었다. 두 포털의 개별 자료 이용 조건은 미확인이다. 검색 결과가 없다고 해서 미공개 원본까지 없다는 뜻은 아니다.

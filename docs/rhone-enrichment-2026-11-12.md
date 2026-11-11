# 론 리외디·생산자 보강 — 2026-11-12

| 항목 | 변경 전 | 변경 후 |
| --- | ---: | ---: |
| 론 생산자 | 184 | 191 |
| 셀러 핀 | 72 | 85 |
| 뀌베 | 1,678 | 1,703 |
| 리외디에 연결된 뀌베 | 4 | 18 |

- **기존 생산자 핀 6곳:** E. Guigal, Domaine Rostaing, Les Vins de Vienne, Maison Ogier, Maison Gabriel Meffre, Arnoux & Fils.
- **신규 생산자·핀 7곳:** 코트 로티의 Christophe Billon, Benjamin et David Duclaux, Burgaud, Christophe Semaska와 샤토뇌프 뒤 파프의 Mayard, La Graveirette, Jérôme Gradassi. Gradassi는 공식 조합의 생산자·주소만 등록했다. 추가 뀌베는 공식 자료로 확인한 범위이며 전수 카탈로그나 재고 목록이 아니다.
- 생산자·조합·등록 자료의 주소를 IGN BAN 번지와 대조했다. 출처 URL, BAN ID, 확인일은 각 생산자 레코드에 기록했다. Guigal은 [SIRENE의 양조 사업장](https://annuaire-entreprises.data.gouv.fr/etablissement/30098661900017)을 사용했다. Château d’Ampuis 본사나 시음 매장과 다르다.
- **11개 리외디에 뀌베 14종 연결:** Hermitage의 Le Méal 2종, L’Hermite 2종, Les Greffieux 1종, Les Bessards 2종; Côte-Rôtie의 La Brocarde, Côte-Rozier, La Viallière, Lancement, Maison Rouge 각 1종; Châteauneuf-du-Pape의 La Grenade 1종; Lirac의 Saint-Geniès-de-Comolas 소재 La Coste 1종. 포도 원산지를 연결한 것이며, 소유권이나 지적 구역 전체에서의 생산을 뜻하지 않는다.
- 에르미타주 근거: [Chapoutier 테루아](https://www.chapoutier.com/fr/journal/dans-les-vignes/hermitage-terroir-vallee-du-rhone), [Le Pavillon 기술 자료](https://www.chapoutier.com/media/produit_ft_import/Selections_Parcellaires/Nouvelles_FT_2025/M._CHAPOUTIER_-_FT_-_Le_Pavillon_-_FR-GB.pdf), [Delas Les Bessards 기술 자료](https://www.delas.com/pdf/fr/les-bessards-vin-parcellaire-23.pdf). 나머지 상품별 출처 URL은 뀌베 레코드에 있다.

## Les Bessards: 새 경계가 아닌 지명 정정

[IGN 지명 검색](https://data.geopf.fr/geocodage/search?q=Les%20Bessards%20Tain-l%27Hermitage&index=poi)의 Tain-l’Hermitage 지명 les Bessards(PAIHABIT0000000006792975, 4.836237 / 45.074577)가 [Etalab의 같은 코뮌 지적도](https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/26/26347/cadastre-26347-lieux_dits.json.gz)에서 BESSAR 도형 안에 있음을 확인했다. 지도·검색·상세에서 와인에 쓰이는 Les Bessards를 표시한다. 원래 지적 이름 BESSAR, 도형, ID는 유지한다. 재생성 전후 AOC·세부 명칭 54개, 리외디 12,160개, AOC 요약선, 리외디 ID 및 각 구역 면적·중심·지형 통계가 동일하다.

## 지도에 표시하지 않은 것

- **Côte Blonde:** [INAO 명세서](https://info.agriculture.gouv.fr/boagri/document_administratif-dceb7462-aee6-4db6-a6f7-a7d5cb91349e/telechargement)와 [Guigal의 La Mouline 자료](https://www.guigal.com/vin/cote-rotie-la-mouline/)에서 지명과 원산지를 확인했다. Ampuis Etalab에 동명 도형이 없고 IGN 지명 검색 결과도 Côte Ferrée로 다른 곳이다. La Mouline 상세에 원산지를 추가하고 경계·좌표는 만들지 않았다.
- **La Crau:** [Vieux Télégraphe](https://www.vieux-telegraphe.fr/)는 고원 단위로 설명한다. Etalab에는 여러 코뮌에 동명 및 동·서·남 구역이 있어 한 구역으로 대체할 수 없다. [Mayard](https://domainemayard.fr/en/)도 자사 La Crau Est를 지적 구역 두 곳의 경계 부근으로 표시한다. Mayard 샤토뇌프 뒤 파프 상세에 블렌딩 출처를 기록하되, 일부만 연결해 전체 원산지처럼 보이게 하지 않았다.
- **좌표 보류:** Faury의 19 bis에는 일치하는 BAN 번지가 없고, Maison Brotte의 확인 주소는 도로 단위로만 검색된다. Louis Chèze·Tardieu-Laurent는 공개 주소가 지명·도로 단위다. 이런 결과를 생산자 핀으로 사용하지 않는다.

## 재현

`python3 scripts/fetch_rhone_sources.py cadastre`로 6개 부서 자료를 확보한다. 기존 `rhone.json`과 변환된 DEM이 있는 환경에서 `go run ./cmd/pipeline extras -only rhone-lieuxdits`로 `rhone.json`과 `rhone-lieuxdits.pmtiles`를 함께 갱신한다. 새 데이터와 콘텐츠는 로컬 검증 대상으로만 반영하며 운영 반영은 별도 승인 대상이다.

로컬 서버에서 `CHROME=… node web/scripts/rhone-coverage.mjs http://127.0.0.1:8090`로 연결 14건, 핀 13곳, 지도에서 밭 → 뀌베 및 생산자 핀 → 상세를 검증한다.

## 검증 결과

- 리외디 타일 재생성: 2,668개 타일. 로컬 서버에서 신규 연결 14건과 생산자 핀 13곳을 읽고, 데스크톱·모바일에서 밭과 와인·생산자 상세까지 열었다. Côte Blonde 설명을 한국어·영어·일본어로 확인했다. Les Bessards와 BESSAR 검색이 같은 장소를 가리킨다.
- Go vet, 변경된 파이프라인 대상 staticcheck, 론 검색·외곽선 계약 테스트, 웹 빌드는 통과했다. 전체 검사는 이 변경과 별개인 보르도·샤블리·부르고뉴 지도 빌드 데이터 기대값, 공유 패키지 staticcheck, 광고 그룹 수·부르고뉴 생산자 소개 번역 검사에서 실패했다.
- Go 전체 서버 테스트는 Sainte-Foy 검색 검사에서 실패했고, 이후 샤블리 테스트를 실행하는 중 10분 제한에 도달했다. 전체 테스트 통과로 보지 않는다.

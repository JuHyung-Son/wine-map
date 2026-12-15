# 프랑스 10개 산지 — 경계·생산자 핀·와인 대조 (2026-12-15)

[이슈 #9](https://github.com/JuHyung-Son/wine-map/issues/9)의 11월 기준은 명칭 164개, 경계 155개였다. 작업 시작점 `ab8e3d0`에는 [랑그도크 12개](languedoc-roussillon-basin-2026-12-10.md)가 이미 들어 있어 176개 중 167개에 INAO 선택자가 있었다. 이번에 7개를 추가했다. 아래는 **새로 만든 로컬 파일 기준**이며 운영 반영 수치가 아니다.

| 산지 | 명칭 / 경계 | 생산자 | 추가 핀 | 누적 핀 | 핀 없음 | 추가 와인 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 알자스 | 66 / 66 | 97 | 6 | 6 | 91 | 0 |
| 보졸레 | 12 / 12 | 124 | 1 | 2 | 122 | 0 |
| 루아르 | 37 / 32 | 253 | 4 | 4 | 249 | 0 |
| 쥐라 | 7 / 7 | 60 | 17 | 17 | 43 | 0 |
| 랑그도크 | 16 / 16 | 301 | 2 | 2 | 299 | 3 |
| 루시용 | 8 / 8 | 85 | 7 | 7 | 78 | 2 |
| 프로방스 | 10 / 6 | 120 | 17 | 17 | 103 | 0 |
| 남서부 | 9 / 9 | 183 | 3 | 3 | 180 | 3 |
| 사부아 | 9 / 9 | 45 | 2 | 2 | 43 | 0 |
| 코르시카 | 9 / 9 | 59 | 1 | 1 | 58 | 0 |
| 합계 | 183 / 174 | 1,327 | 60 | 61 | 1,266 | 8 |

## INAO 원본과 남은 경계

[INAO 도면 포털 안내](https://inao.gouv.fr/portail-plans-delimitation)가 연결하는 [data.gouv.fr 필지 공개 자료](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)에서 2026-12-15에 내려받은 [2026-11-30 SHP ZIP](https://static.data.gouv.fr/resources/delimitation-parcellaire-des-aoc-viticoles-de-linao/20261130-223943/2026-11-30-delim-parcellaire-aoc-shp.zip). Licence Ouverte (`fr-lo`). 법적 도면, 식재 또는 소유 경계가 아니다.

- 데이터셋 `5aaf6b7ec751df67b0d7a87f`, 리소스 `e79a7c68-2fe4-4225-a802-8379a8d6426c`, 267,465,065바이트. ZIP CRC와 배포 SHA-1 `a037daee56b6faa51fc324c0bbc4c7bc3411af92` 일치. SHA-256 `150c177796d2e0ead49ae2a6591d8dddff3b3e75e68f9be695cf2514b48ffb37`.
- DBF 11,765행에서 아래 ID별 와인 명칭이 하나인지, `type_prod=Vins`, `signe=AOC`, `type_denom=appellation`인지 확인했다. SHX의 대응 위치에서 SHP 폴리곤을 확인했다. 행 수는 독립 필지 수가 아니다.
- 남서부 추가: Bergerac 63(90행), Côtes de Bergerac 65(90행), Gaillac 93(68행), Gaillac premières côtes 95(10행), Fronton 85(20행). 새 경계의 동쪽 2.2872°와 북쪽 45.0072°까지 보이도록 탐색 범위를 넓혔다. 지형 DEM을 새로 만들지는 않았다.
- 루시용 추가: Rivesaltes 1404(93행), Muscat de Rivesaltes 1397(97행). Rivesaltes의 서로 다른 SHP 본문 92개가 모두 Muscat에도 있다. Bergerac과 Côtes de Bergerac은 90개 중 73개가 동일하다. 같은 도형이라도 명칭과 와인 연결은 분리한다.
- 랑그도크 재확인: Corbières 1307(87행), Minervois 1331(61행), Saint-Chinian 1701(20행), Montpeyroux 2951(4행). 기존 항목을 중복 추가하지 않았다.
- **루아르 5개**: Saumur Puy-Notre-Dame, Muscadet Sèvre et Maine의 Château-Thébaud, Goulaine, Monnières–Saint-Fiacre, Mouzillon–Tillières. **프로방스 4개**: Cassis, Côtes de Provence의 Fréjus, Pierrefeu, Notre-Dame des Anges. 이번 판에도 이 세부 명칭의 필지 벡터가 없다. 상위 AOC·코뮌·도면 PDF로 대신하지 않고 검색·상세만 제공한다. [11월 9일판의 위상 문제 후보 25행](france-tile-qa-2026-11-20.md)은 수정하지 않았고 새 판의 오류 수로 간주하지도 않는다.

## 생산자 위치

[핀 없는 1,266곳의 이름과 ID](france-unpinned-2026-12-15.md). 개별 근거는 [생산자 파일](../content/producers.json)의 `address`, `lonlat`(경도·위도), `coord_src`, `coord_evidence`에 기록했다. 위치 확인일은 2026-12-15이고 기존 RVF 프로필 확인일과 별개다.

- Château Thivin, Domaine Huet, Mas Cal Demoura, Clos d’Alzeto는 생산자가 직접 공시한 GPS를 사용했다.
- 나머지 56곳은 생산자 공식 주소 15곳과 산지 명부 41곳([쥐라](https://www.jura-vins.com/tous-les-domaines.htm) 15, [프로방스](https://www.vinsdeprovence.com/le-vignoble/annuaire) 17, [루시용](https://www.roussillon.wine/vins-et-terroirs/annuaire/) 5, [루아르](https://www.vinsdeloire.fr/fr/caves-touristiques) 3, [가이약](https://www.vins-gaillac.com/nos-vignerons/annuaire-du-vignoble/mas-des-combes-2/) 1)를 [IGN Géoplateforme 주소 검색](https://data.geopf.fr/geocodage/search)으로 대조했다. BAN, Licence Ouverte, `index=address`, `type=housenumber`. 번지·도로명·우편번호·도시가 일치하는 결과만 채택하고 BAN ID를 남겼다. 주소 위치이지 출입구 실측이나 밭 위치가 아니다.
- Domaine de la Pépière와 Domaines Schlumberger는 거리 단위 결과, Domaine Pré Baron은 주소와 지도 위치 불일치, Domaine du Deffends는 복수 주소여서 보류했다. 미확인 생산자에 코뮌 중심을 쓰지 않았다.

## 뀌베와 보류 항목

생산자 원문 확인일 2026-12-15. 기존 와인은 이동하지 않았다. 누적 764곳에 3,627종이 연결됐다. 아래는 확인된 사례이며 전 상품이나 현재 재고 목록이 아니다.

| 지도 ID | 생산자 | 공식 근거 |
| --- | --- | --- |
| corbieres | Cave d'Embres-et-Castelmaure | [À Bout de Source – Les Co(o)pains d’abord 2024](https://www.castelmaure.com/wp-content/uploads/2025/07/FT-FMR-2024.pdf) |
| minervois | Château Sainte-Eulalie | [Buona Pulcella](https://www.chateausainteeulalie.com/wp-content/uploads/2021/04/BUONA-PULCELLA-2023.pdf) |
| saint-chinian | Château de Viranel | [Intuition Rouge](https://viranel.fr/actualites-languedoc/intuition-rouge-aop-saint-chinian/) |
| bergerac | Château de La Jaubertie | [Mirabelle Rouge](https://www.chateau-jaubertie.com/produit/cuvee-mirabelle-rouge-2018/) |
| gaillac | Mas des Combes | [Rouge 2019 (tradition)](https://remilarroque.com/wp-content/uploads/2021/12/20210927-FICHE-TECH-ROUGE-TRAD-19.pdf) |
| fronton | Domaine Le Roc | [Le Classique](https://www.leroc-fronton.com/wp-content/uploads/2017/02/CLASSIQUE.pdf) |
| rivesaltes | Arnaud de Villeneuve | [Rivesaltes Grenat Tradition](https://arnauddevilleneuve.com/nos-vins/) |
| muscat-de-rivesaltes | Mas Amiel | [Muscat 2025](https://www.masamiel.fr/products/muscat-2025) |

- [기존 보류 내역](france-rvf-content-2026-11-20.md)의 동일성 충돌·범위 밖 프로필 22개는 유지했다. Château de Lavernette·Château des Bachelards 등 기존 부르고뉴 레코드와의 중복, Bugey 등 범위 밖 사례다. 기존 기록에 22개의 개별 ID 전부가 없어 나머지 이름을 추측하지 않았다.
- [구 Languedoc Montpeyroux 라벨](france-south-sources-2026-11-20.md)을 신설 Montpeyroux로 소급하지 않았다. Côtes de Bergerac·Gaillac premières côtes도 개별 상품을 확인하기 전에는 인접 명칭의 와인을 가져오지 않는다. 옛 Pic Saint-Loup 표기, 발포 여부 불명인 Saumur, 밭이 불명확한 Alsace Grand Cru도 기존 보류 기준을 유지한다.

## 재현과 검증

```sh
mkdir -p .tmp
export TMPDIR="$PWD/.tmp"
go run ./cmd/pipeline france -inao .data/raw/2026-11-30_delim-parcellaire-aoc-shp -out .tmp/france-build
WINEMAP_FRANCE_TEST_DIR="$PWD/.tmp/france-build" go test ./... -count=1
go vet ./... && scripts/staticcheck.sh ./...
(cd web && npm ci && npm run build && npm test && npm run check:features)
```

- 별도 `validate` 하위 명령은 없다. 카탈로그 검사, 파이프라인, 실산출물 `TestFranceArchive`와 서버 기동 시 콘텐츠 검사를 사용했다. 3,748행, 174개 기준점의 z13 면·라벨 및 9개 미제공 명칭의 위치 부재를 확인했다.
- 추가 직후 z9 259/188 타일이 607,386바이트로 512 KiB 한도를 넘었다. INSEE 코뮌 코드 순으로 안정 정렬해 같은 좌표가 gzip 압축 창 안에 들도록 했다. 해당 타일은 264,468바이트, 전체 최대 327,141바이트다. 정렬 전후 색인은 바이트 단위로 같고 14,171개 타일의 132,443개 피처는 타일·레이어별 순서를 제외하고 도형·속성이 동일했다. 코뮌 **경계**를 사용하지 않았다.
- 이 워크트리에는 전체 운영 지도 데이터가 없다. 로컬 서버에서 타 산지의 필수 기본 아카이브는 빈 테스트용 파일을 사용했고, 프랑스는 실제 생성한 두 파일과 10개 산지 생산자 1,327건을 사용했다. 다른 산지 실데이터 의존 테스트는 기본 skip 대상이다. IGN 배경과 DEM은 검증하지 않았다.
- 로컬 HTTP: 183개 명칭 검색 및 경계 유무, 생산자 좌표, 신규 와인 8종의 생산자↔원산지 연결, 3개 언어 × 산지 안내 10개를 대조했다. Chrome에서 영어 데스크톱·한국어/일본어 모바일 크기로 Gaillac·Bergerac·Fronton·Muscat de Rivesaltes·Rivesaltes 면, Zind-Humbrecht·Le Roc·Mas des Combes 핀, Bergerac → Mirabelle Rouge 상세 이동을 확인했다.
- 코드만 반영하면 기존 파일에 없는 명칭은 검색·상세만 제공한다. 경계 표시에는 같은 빌드의 `france.json`과 `france.pmtiles`가 함께 필요하다. 원본·빌드 파일은 커밋하지 않으며 데이터 업로드는 별도다.

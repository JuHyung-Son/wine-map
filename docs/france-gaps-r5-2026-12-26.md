# 프랑스 10개 산지 공백 5차와 큰 경계 파일 점검 — 2026-12-26

[이슈 #9](https://github.com/JuHyung-Son/wine-map/issues/9)의 다음 배치다. 기준은 `fdbb033`이고 근거 확인일은 2026-12-26이다. 앞 배치는 [4차](france-gaps-r4-2026-12-24.md)다. 핀 수는 저장소 데이터 기준이며 운영 반영 수치가 아니다.

## 경계 없는 9개 명칭

새로 넣은 경계는 없다. 9개 모두 INAO 공개 필지 자료에 없다.

| 산지 | 명칭 | INAO 필지 행 |
| --- | --- | ---: |
| 루아르 | Saumur Puy-Notre-Dame | 0 |
| 루아르 | Muscadet Sèvre et Maine Château-Thébaud | 0 |
| 루아르 | Muscadet Sèvre et Maine Goulaine | 0 |
| 루아르 | Muscadet Sèvre et Maine Monnières–Saint-Fiacre | 0 |
| 루아르 | Muscadet Sèvre et Maine Mouzillon–Tillières | 0 |
| 프로방스 | Cassis | 0 |
| 프로방스 | Côtes de Provence Fréjus | 0 |
| 프로방스 | Côtes de Provence Pierrefeu | 0 |
| 프로방스 | Côtes de Provence Notre-Dame des Anges | 0 |

- [INAO 필지 자료](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)의 최신 판은 여전히 2026-11-30판이다(SHA-1 `a037daee56b6faa51fc324c0bbc4c7bc3411af92`). 그 뒤에 나온 판은 없다.
- 그 판의 DBF 11,765행을 모든 열에서 다시 검색했다. 지명으로 걸리는 행은 같은 이름의 코뮌에 있는 다른 AOC(Saumur, Muscadet, Côtes de Provence 등)의 행이다. Muscadet Sèvre et Maine의 지리 명칭은 Clisson·Gorges·Le Pallet만, Côtes de Provence는 Sainte-Victoire·La Londe만 있다.
- data.gouv.fr의 INAO 자료는 이 필지 자료와 코뮌 목록인 [AOC/AOP 지리 구역](https://www.data.gouv.fr/datasets/53698ecca3a729239d203579)(2025-10-09)뿐이다. 코뮌 목록은 필지 경계가 아니므로 쓰지 않았다.

## 핀 수

| 산지 | 생산자 | 이전 핀 | 추가 | 이후 핀 | 핀 없음 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 알자스 | 97 | 91 | 0 | 91 | 6 |
| 보졸레 | 124 | 68 | 2 | 70 | 54 |
| 루아르 | 253 | 117 | 6 | 123 | 130 |
| 쥐라 | 60 | 38 | 1 | 39 | 21 |
| 랑그도크 | 301 | 105 | 4 | 109 | 192 |
| 루시용 | 85 | 50 | 0 | 50 | 35 |
| 프로방스 | 120 | 60 | 3 | 63 | 57 |
| 남서부 | 183 | 67 | 6 | 73 | 110 |
| 사부아 | 45 | 23 | 0 | 23 | 22 |
| 코르시카 | 59 | 3 | 1 | 4 | 55 |
| 합계 | 1,327 | 622 | 23 | 645 | 682 |

- 보졸레 (2): Domaine Béroujon · Domaine Daniel Rampon
- 루아르 (6): Château de Brissac · Domaine Jean-Luc Viaud · Domaine Vincent Giraudon · Domaine de la Paroisse · Domaine des Jumeaux · Domaine du Moulin Giron
- 쥐라 (1): Domaine Jean-Claude Credoz
- 랑그도크 (4): Domaine Ribiera · Domaine Rose et Paul · Mas du Pountil · les Vignerons de Barjac
- 프로방스 (3): Château de Bellet · Clos Saint-Vincent · Domaine de Triennes
- 남서부 (6): Château Tuquet Monceau · Château de Lacroux · Domaine de Long Pech · Domaine de Magnaut · Domaine de Rubens · Lou Gaillot
- 코르시카 (1): Clos de Bernardi

추가한 23곳은 모두 `lonlat`이 비어 있던 레코드다. 위치 필드 4개(`address`, `lonlat`, `coord_src`, `coord_evidence`) 외에는 바뀌지 않았고, 기존 핀은 그대로다. 생산자별 근거와 보류 사유 705건은 [판정표](france10-r5-locations-2026-12-26.csv)에 있다.

## 근거

채택 조건은 4차와 같다. 번지·접미사·도로명·우편번호·코뮌이 IGN BAN 번지(`housenumber`)와 일치해야 한다. 대표 근거는 생산자 공식 사이트 21곳, SIRENE 2곳(Domaine des Jumeaux, Domaine de Rubens)이다. 주소점이며 출입구나 밭의 실측 위치가 아니다.

4차에서 찾지 못한 근거는 다음 조사로 나왔다.

- 사이트가 기록되지 않은 398곳은 생산자 이름으로 도메인을 찾고, 페이지에 생산자 이름과 주소가 있는지 확인했다. 찾은 사이트는 근거로만 썼고 `site` 필드는 바꾸지 않았다.
- 사이트가 있는 307곳은 구조화 데이터의 주소와 방문·판매 조건 페이지까지 읽었다.
- SIRENE는 두 번째 소유자, 소유자 전체 이름, 상호로 도 단위까지 다시 검색했다.

4차에서 개별 보류한 92곳 중 Domaine Béroujon과 Domaine Vincent Giraudon만 풀렸다. 두 곳 모두 생산자 사이트가 주소를 확인한다. 나머지는 새 근거가 없거나 근거끼리 여전히 다르다.

근거 23건의 URL을 다시 열어 번지와 우편번호를 확인했고, 좌표 역검색으로 같은 BAN 번지가 나오는지 대조했다.

## 핀이 없는 682곳

| 사유 | 생산자 |
| --- | ---: |
| RVF에 번지가 없고, 번지까지 맞는 공식 주소도 찾지 못함 | 412 |
| RVF 주소에 번지가 있으나 BAN 번지와 일치하지 않음 | 61 |
| 등록부 주소가 BAN 번지와 일치하지 않음 | 57 |
| RVF에 우편주소가 없음 | 47 |
| 번지 후보를 찾았으나 개별 검토에서 보류 | 105 |
| 합계 | 682 |

이번에 후보를 찾고도 보류한 주요 예다.

- 번지 충돌: Château Dalmeran(사이트 43, SIRENE 45), Château Vignelaure(사이트 550과 5210), Gilles Persilier(SIRENE 3, 관광청 3 bis), Château de Grandmont(사이트 401, RVF 337)
- 우편용·본점 주소: Mas Fongal(셀러는 다른 번지이고 BAN에 없음), Les Poëte, Le Clos du Breil
- 중복 프로필: Domaine Camp-Galhan은 이미 핀이 있는 Camp Galhan과, Triennes는 이번에 핀을 넣은 Domaine de Triennes와 같은 생산자다. 레코드를 합치지는 않았다.

## 1 MB를 넘는 경계 GeoJSON 6개

6개 모두 운영에서 R2 PMTiles로 제공된다. 새로 변환하거나 업로드할 파일은 없고, 코드도 바꾸지 않았다.

| 파일 (`web/public/data/`) | GeoJSON 바이트 | R2 아카이브 (바이트) | R2 리비전 = 로컬 재빌드 | 운영에서 GeoJSON을 받는가 | GeoJSON의 역할 |
| --- | ---: | --- | --- | --- | --- |
| `niederoesterreich-rieden` | 3,471,346 | `niederoesterreich-rieden.pmtiles` (3,849,584) | `d2edc797ce53` 일치 | 아니요 | 빌드 입력, 타일 응답 실패 시 대체, 테스트 |
| `piemonte-mga` | 2,759,023 | `geography/piemonte-mga.pmtiles` (605,204) | `6e150c11ab9f` 일치 | 아니요 | 빌드 입력, 검사 스크립트. 대체 경로 없음 |
| `bordeaux-appellations` | 2,727,012 | `bordeaux-appellations.pmtiles` (2,901,844) | `98f2442aec9b` 일치 | 아니요 | 빌드 입력, 타일 응답 실패 시 대체, 테스트 |
| `tasmania` | 1,645,472 | `tasmania.pmtiles` (1,972,129) | `0e6d794103bc` 일치 | 아니요 | 빌드 입력, 타일 응답 실패 시 대체, 테스트 |
| `burgenland-rieden` | 1,487,684 | `burgenland-rieden.pmtiles` (1,844,146) | `58075dba72dd` 일치 | 아니요 | 빌드 입력, 타일 응답 실패 시 대체, 테스트 |
| `adelaide-hills-geology` | 1,104,119 | `adelaide-hills-geology.pmtiles` (976,633) | `ee0c91494423` 일치 | 아니요 | 빌드 입력, 타일 응답 실패 시 대체, 테스트 |

- `https://tiles.winegis.com/current/`의 `revisions.json`, 각 `tile.json`과 표본 타일을 읽기 전용으로 확인했다. 리비전은 `deploy/r2_current.py`와 같은 방식으로 크기와 ETag에서 계산했다. 일치하면 R2의 아카이브가 현재 GeoJSON으로 만든 결과와 같다는 뜻이다.
- 로컬 서버를 운영 타일 주소(`WINEMAP_TILES_ORIGIN`)로 띄우고 6곳을 브라우저로 열었다. 6개 모두 R2 타일이 정상 응답했고 GeoJSON 요청은 0건이었다. 운영 사이트는 GA 통계 때문에 브라우저로 열지 않았다.
- 로컬 서버(`WINEMAP_TILES_ORIGIN` 미설정)에 아카이브가 없으면 `piemonte-mga`를 제외한 5개는 GeoJSON을 받는다. 의도한 동작이다.
- `piemonte-mga`의 `tile.json`은 404지만 앱이 요청하지 않는 주소다. 타일은 `/tiles/italy-geography/piemonte-mga/`에서 정상 응답한다.

## 재현

```sh
python3 scripts/apply_france10_r5_pins.py   # 판정표의 accept 행만 적용한다. 이미 적용한 행은 건너뛴다
```

첫 적용 23건, 재실행 0건이다. 다른 좌표가 이미 있으면 중단한다.

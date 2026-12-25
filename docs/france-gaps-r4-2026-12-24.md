# 프랑스 10개 산지 생산자 핀 4차 — 2026-12-24

[이슈 #9](https://github.com/JuHyung-Son/wine-map/issues/9)의 다음 배치다. 기준은 `c75250c`이고, 근거 확인일은 2026-12-25(한국 시간)다. 로컬 데이터 기준이며 운영 반영 수치가 아니다. 앞 배치: [12월 15일](france-gaps-2026-12-15.md), [12월 20일 판정표](france10-rvf-ban-locations-2026-12-20.csv).

## 핀 수

| 산지 | 생산자 | 이전 핀 | 추가 | 이후 핀 | 핀 없음 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 알자스 | 97 | 91 | 0 | 91 | 6 |
| 보졸레 | 124 | 67 | 1 | 68 | 56 |
| 루아르 | 253 | 95 | 22 | 117 | 136 |
| 쥐라 | 60 | 37 | 1 | 38 | 22 |
| 랑그도크 | 301 | 90 | 15 | 105 | 196 |
| 루시용 | 85 | 47 | 3 | 50 | 35 |
| 프로방스 | 120 | 55 | 5 | 60 | 60 |
| 남서부 | 183 | 37 | 30 | 67 | 116 |
| 사부아 | 45 | 18 | 5 | 23 | 22 |
| 코르시카 | 59 | 3 | 0 | 3 | 56 |
| 합계 | 1,327 | 540 | 82 | 622 | 705 |

기존 핀 540곳은 바꾸지 않았다. 추가한 82곳은 모두 `lonlat`이 비어 있던 레코드이며, 위치 필드 4개(`address`, `lonlat`, `coord_src`, `coord_evidence`) 외에는 바뀌지 않았다. 생산자별 근거와 보류 사유 787건은 [판정표](france10-r4-locations-2026-12-24.csv)에 있다.

## 추가한 핀의 근거

대표 근거 기준이다. 생산자 사이트와 등록부가 함께 확인한 경우 나머지 URL은 판정표 `other_evidence`에 있다.

| 대표 근거 | 핀 |
| --- | ---: |
| 생산자 공식 사이트의 주소 | 26 |
| SIRENE 등록 주소 ([recherche-entreprises](https://recherche-entreprises.api.gouv.fr/)) | 35 |
| RVF 공개 프로필 주소 | 12 |
| Agence Bio 공식 명부 ([API](https://opendata.agencebio.org/)) | 9 |

- 보졸레 (1): Domaine Bertrand Duperray
- 루아르 (22): Château de Suronde · Domaine Bideau-Giraud · Domaine Champeau · Domaine Daniel Tévenot · Domaine François Chidaine · Domaine Geoffrenet-Morval · Domaine Hubert et Olivier Sinson · Domaine Laurent · Domaine Les Grandes Vignes · Domaine Luc et Fabrice Martin · Domaine de Cézin · Domaine de Montgilet · Domaine de la Barbinière · Domaine de la Gabillière / Lycée viticole · Domaine de la Rochette - Villemontais · Domaine des Palais · Domaine du Colombier - Tilleres · La Clef du Récit · Rousseau Frères · Union des vignerons de Saint-Pourçain · Vignoble Alain Robert et Fils · Vignobles des Blondins
- 쥐라 (1): Domaine du Pélican
- 랑그도크 (15): Clos des Roques · Domaine La Croix Belle · Domaine La Michelle · Domaine Les Cascades · Domaine Ligneres-Lathenay · Domaine Sainte Léocadie · Domaine de La Devèze · Domaine de l'Arjolle · La Traversée · Le Muscat · Les Collines du Bourdic · Les vignerons de Saint-Dezery · Maison Guinot · Mas Montel · Mas des Cabres
- 루시용 (3): Domaine Danjou-Banessy · Domaine Matassa · Mas den Founs
- 프로방스 (5): Cellier de Laure · Domaine Saint Roman d'Esclans · Domaine Tropez · Domaine du Paternel · Mas de la Dame
- 남서부 (30): Château Barouillet · Château Fayet · Château Kalian · Château Laur · Château Monbazillac · Château Tirecul La Gravière · Château du Bloy · Clos Joliette · Clos Lapeyre · Clos des Verdots · Domaine Cauhapé · Domaine Chiroulet · Domaine Courège-Longue · Domaine Duffau · Domaine Gaillot · Domaine Heugarot · Domaine Roumagnac · Domaine Salvy · Domaine Sarrabelle · Domaine Thorin · Domaine d'Arton · Domaine d'Embidoure · Domaine de Ferrant · Domaine de Gensac · Domaine de Grimardy · Domaine de Lacquy · Domaine de Maouries · Domaine des Frétillères · Le Jonc-Blanc · Les Vignerons de Saint-Sardos
- 사부아 (5): Cave du Prieuré · Domaine Denis et Didier Berthollier · Domaine Dupraz · Domaine Grisard · Domaine Pascal et Annick Quenard

좌표는 모두 [IGN Géoplateforme 주소 검색](https://data.geopf.fr/geocodage/search)이 돌려준 BAN 번지(`housenumber`)다. 채택 조건:

- 번지, bis/ter, 도로명, 우편번호, 코뮌이 모두 일치한다. 대소문자·악센트·관사와 `RTE`=`Route`, `RD`=`Route Départementale`, `B`=`bis`, `Deux`=`2` 같은 표기 차이만 허용했다.
- 합병 코뮌은 근거 주소가 새 코뮌 이름을 쓰는 경우만 넣었다(Montgilet, Colombier). Rousseau Frères의 Esvres-sur-Indre는 Esvres, Geoffrenet-Morval의 Château Meillant는 Châteaumeillant의 다른 표기로 보았다.
- 본점 주소가 와이너리가 아닐 수 있으므로, SIRENE·Agence Bio만 있는 곳은 RVF가 적은 도로와 같거나, RVF가 적은 지명 또는 생산자 이름의 IGN 지명에서 400 m 안쪽인지 확인했다. 비교할 지명이 없으면 RVF와 같은 코뮌이고 상호나 소유자 이름이 같은 사업자만 넣었다.
- 주소점이며 출입구나 밭의 실측 위치가 아니다.

근거 82건의 URL을 다시 열어 번지와 우편번호를 대조했다. Domaine de Gensac과 Domaine Denis et Didier Berthollier의 사이트는 첫 수집에서 주소를 확인했지만 재접속은 403으로 막혔다.

## 핀이 없는 705곳

| 사유 | 생산자 |
| --- | ---: |
| RVF에 번지가 없고, 번지까지 맞는 공식 주소도 찾지 못함 | 424 |
| RVF 주소에 번지가 있으나 BAN 번지와 일치하지 않음 | 68 |
| 등록부 주소가 BAN 번지와 일치하지 않음 | 62 |
| RVF에 우편주소가 없음 | 59 |
| 번지 후보를 찾았으나 개별 검토에서 보류 | 92 |
| 합계 | 705 |

번지 후보가 있었지만 보류한 곳이다. 개별 사유는 판정표에 있다. 주로 판매점·본사 주소, 근거끼리 다른 번지, 다른 코뮌, 가족 이름이 같은 여러 생산자다.

- 알자스: Cave Materne-Haegelin et Filles · Domaines Schlumberger
- 보졸레: Alexandre Burgaud · Château de Fleurie · Château de Grandmont · Domaine Béroujon · Domaine Gravallon-Lathuillière · Domaine Xavier et Nicolas Barbet · Domaine Yves Durand · Domaine de la Roche-Thulon · Domaine des Billards · Domaine des Frontières · Vignoble Livet
- 루아르: Cave du Père Auguste · Château de Brézé · Château de Tracy · Clos Saint-André · Complices de Loire · Domaine Claude Courtois · Domaine Dutertre · Domaine Fabrice Gasnier · Domaine Godefroy · Domaine Isabelle et Pierre Clément · Domaine La Tour de Pierre · Domaine Quintin Frères · Domaine Saint-Nicolas · Domaine Van Remoortere · Domaine Vincent Giraudon · Domaine Xavier Fresneau · Domaine de la Louvetrie · Domaine du Pré Semelé · Domaine du Pré Semlé · Robert et Marcel
- 쥐라: André Bonnot · Domaine Guy Boudet · Jean Gros
- 랑그도크: Château Fabre-Cordon · Château Vieux Moulin - Montbrun des Corbières · Château de Lascaux · Domaine Comte de Margon · Domaine Gayda · Domaine Guilhem Barré · Domaine La Colombette · Domaine La Grange · Domaine La Truffière · Domaine Léon Barral · Domaine de Cazaban · Domaine de Clovallon · Domaine de La Cendrillon · Domaine de Martinolles · Domaine de Massereau · Domaine de la Provenquière · Domaine du Bosc Rochet · Domaine du Mas des Armes · Mas des Caprices · Roc d'Anglade
- 루시용: Château Feillluns · Château Mossé · Clos des Vins d'Amour · Domaine Lafforgue · Domaine Madeloc · Domaine Rossignol · Domaine Trilles · Les Clos de Paulilles
- 프로방스: Château Guilhem Tournier · Château Sainte-Anne · Domaine Les Terres Promises · Domaine Silvy · Domaine de Valdition · La Roque
- 남서부: Château Clamens · Château du Pouey · Domaine Entras · Domaine Gutizia · Domaine Rességuier · Domaine de Brin · Domaine de Joÿ · Domaine de Laballe · Domaine de Lancement · Domaine des Cassagnols · Domaine d’en Ségur · La Maison des Maines · Le Clos du Breil
- 사부아: Domaine Eugène Carrel et Fils · Domaine Jean Masson et Fils · Domaine Les Aricoques · Domaine Philippe Grisard · Domaine Serge Bouchez
- 코르시카: Domaine Pasqua · Domaine San Micheli · Terrazza Isula · Villa Angeli

Domaine Xavier Fresneau, Domaine Gravallon-Lathuillière, Jean Gros는 이미 핀이 있거나 이번에 핀을 넣은 생산자와 주소가 같은 중복 프로필로 보인다. Domaine du Pré Semelé와 Domaine du Pré Semlé도 같은 생산자로 보인다. 레코드를 합치지는 않았다.

## 경계 없는 9개 명칭

새로 넣은 경계는 없다. 2026-12-25에 확인한 결과다.

- [INAO 필지 자료](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)(`5aaf6b7ec751df67b0d7a87f`)의 최신 SHP는 이전 배치와 같은 2026-11-30판이다. 리소스 `e79a7c68-2fe4-4225-a802-8379a8d6426c`, SHA-1 `a037daee56b6faa51fc324c0bbc4c7bc3411af92`. 다른 리소스는 2020년 마르티니크 럼 자료뿐이다.
- ZIP 안의 DBF 11,765행을 다시 읽어 `app`·`denom`을 검색했다. 루아르의 Saumur Puy-Notre-Dame, Muscadet Sèvre et Maine의 Château-Thébaud·Goulaine·Monnières–Saint-Fiacre·Mouzillon–Tillières, 프로방스의 Cassis, Côtes de Provence의 Fréjus·Pierrefeu·Notre-Dame des Anges는 모두 0행이다.
- [AOC/AOP 지리 구역](https://www.data.gouv.fr/datasets/53698ecca3a729239d203579)(2025-10-09 CSV)은 코뮌 목록이라 필지 경계로 쓸 수 없다. Cassis만 명칭으로 나온다.
- data.gouv.fr에서 `cassis AOC`, `INAO appellation`, `saumur puy-notre-dame`, `muscadet sevre et maine`, `cotes de provence notre-dame des anges`는 0건이다. `delimitation parcellaire AOC`와 `aires geographiques AOC AOP`는 위 두 자료와 트루아 지역의 코뮌 표만 나온다. IGN Géoplateforme WFS 목록에도 AOC·INAO 레이어가 없다.

9개 명칭은 계속 검색·상세만 제공한다. 코뮌 경계나 PDF로 대신하지 않았고, [위상 문제 25행](france-tile-qa-2026-11-20.md)도 수정하지 않았다.

## 카탈로그 밖 AOC

이슈에서 기다리던 Corbières, Minervois, Saint-Chinian, Bergerac, Gaillac, Fronton, Rivesaltes, Muscat de Rivesaltes, Montpeyroux는 이미 카탈로그와 경계에 있다.

같은 INAO 원본에는 카탈로그에 없지만 공식 명칭과 벡터가 모두 있는 명칭이 더 있다. 괄호는 원본 행 수다. **이번에는 추가하지 않았다.** Boutenac, La Livinière, Crémant de Limoux는 6개 언어 산지 안내가 "이 목록에 없다"고 설명하고 있고, 어느 명칭이든 타일 재생성과 데이터 업로드가 필요하다. 무엇을 넣을지는 별도로 정한다. 와인을 다른 AOC 아래로 옮기지 않았다.

| INAO 사무소 | 명칭 | AOC (INAO ID, 행 수) | 지리 명칭 |
| --- | ---: | --- | ---: |
| 앙제(루아르 서부) | 21 | Anjou Brissac `240` (8), Anjou Villages `176` (44), Anjou-Coteaux de la Loire `174` (10), Cabernet d'Anjou `179` (106), Coteaux de l'Aubance `183` (8), Crémant de Loire `195` (260), Fiefs Vendéens Brem `2341` (5), Fiefs Vendéens Chantonnay `2346` (1), Fiefs Vendéens Mareuil `2342` (7), Fiefs Vendéens Pissotte `2343` (1), Fiefs Vendéens Vix `2344` (4), Haut-Poitou `2305` (25), Rosé d'Anjou `220` (106), Rosé de Loire `221` (245), Savennières Roche aux Moines `2520` (1) | 6 |
| 투르(루아르 중부·상류) | 24 | Cheverny `181` (23), Coteaux du Loir `193` (20), Coteaux du Vendômois `1587` (27), Cour-Cheverny `194` (11), Côte roannaise `556` (14), Côtes d'Auvergne `2017` (60), Côtes du Forez `1284` (17), Jasnières `196` (2), Orléans `1756` (12), Orléans-Cléry `1755` (5), Saint-Nicolas-de-Bourgueil `222` (1), Saint-Pourçain `1841` (19), Touraine Noble Joué `239` (5), Valençay `1679` (12) | 10 |
| 몽펠리에(랑그도크) | 24 | Clairette du Languedoc `1294` (11), Grés de Montpellier `2917` (44), Muscat de Frontignan ou Frontignan ou Vin de Frontignan `1394` (2), Muscat de Lunel `1399` (4), Muscat de Mireval `1400` (2), Sable de Camargue `2912` (8) | 18 |
| 나르본(랑그도크·루시용) | 9 | Boutenac `2643` (10), Crémant de Limoux `1291` (40), Grand Roussillon `1395` (97), La Livinière `1334` (6), Muscat de Saint-Jean-de-Minervois `1401` (1) | 4 |
| 라발레트뒤바르(프로방스) | 2 | Les Baux de Provence `1391` (7), Palette `1383` (3) | 0 |
| 가이약(남서부) | 6 | Brulhois `2306` (22), Coteaux du Quercy `1852` (33), Côtes de Millau `1895` (17), Entraygues - Le Fel `2303` (8), Estaing `2304` (3), Marcillac `110` (11) | 0 |
| 포(남서부) | 4 | Béarn `61` (81), Irouléguy `100` (15), Saint-Mont `1905` (46), Tursan `2307` (36) | 0 |
| 콜마르(알자스 주변) | 2 | Côtes de Toul `54` (8), Moselle `1854` (18) | 0 |

동일성 충돌·범위 밖 [보류 프로필 22개](france-rvf-content-2026-11-20.md)는 그대로다.

## 재현과 검증

```sh
python3 scripts/apply_france10_r4_pins.py   # 판정표의 accept 행만 적용한다. 이미 적용한 행은 건너뛴다
```

- 첫 실행 82건, 재실행 0건. 다른 좌표가 이미 있으면 중단한다.
- 전체 생산자를 ID별로 비교했다. 바뀐 레코드는 승인한 82곳뿐이고, 다른 산지를 포함한 기존 핀 3,828곳은 같다.
- 로컬 서버와 브라우저 화면은 확인하지 않았다. 이 워크트리에는 서버 실행에 필요한 지도 데이터가 없다.

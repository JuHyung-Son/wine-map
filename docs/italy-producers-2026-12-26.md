# 이탈리아 생산자 추가와 에트나·키안티 좌표 보강 (2026-12-26)

생산자가 0곳이던 8개 산지에 78곳을 추가하고, 에트나에서 좌표가 없던 46곳 중 12곳을 채웠다(이슈 #11). 키안티 클라시코 5곳은 그대로 비어 있다. 밭, Contrada, 원산지 경계는 바꾸지 않았다. 모든 점은 생산자 대표 위치이며 밭이나 소유 경계가 아니다.

## 좌표 기준

- 생산자 여부는 각 산지 협회의 회원 명부로 확인했다. 알토 아디제는 [Vini Alto Adige](https://www.vinialtoadige.com/it/viticoltori/produttori-di-vino) 생산자 페이지를 썼다.
- `official-directory`는 협회가 회원별로 공개한 좌표다. OSM에 같은 이름의 객체가 있으면 거리를 재서 200 m 안에서 맞는 것만 썼다. Dei, Adami, Ca’ del Bosco는 대조할 OSM 객체를 찾지 못해 협회 좌표만 근거로 한다.
- `osm`은 와이너리 이름이 붙은 OpenStreetMap 객체다(ODbL). 협회가 좌표를 공개하지 않거나, 협회 점이 멀고 OSM이 공식 주소의 번지나 생산자 이름과 맞을 때 썼다.
- 발폴리첼라의 Tommaso Bussola, Zýmē, Corte Rugolin, Manara는 협회 점과 OSM 좌표가 소수점까지 같아 한쪽이 다른 쪽을 옮긴 것일 수 있다. OSM 객체의 번지가 생산자 사이트의 주소와 같은 것을 따로 확인했다.
- 78곳 모두 `web/public/data/<산지>.geojson` 경계 안에 있다. `web/src/italy-geography-gaps.test.ts`가 검사한다.
- 와인은 넣지 않았다(`wines: []`).

## 추가한 생산자

### 볼게리 (9곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Tenuta San Guido | 10.6000566, 43.2322887 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/tenuta-san-guido/) | [OSM](https://www.openstreetmap.org/way/777353915), 협회 점과 137 m |
| Ornellaia | 10.6116508, 43.2115188 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/ornellaia-masseto/) | [OSM](https://www.openstreetmap.org/node/604976939), 협회 점과 38 m |
| Ca' Marcanda | 10.6176528, 43.1936278 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/ca-marcanda/) | [OSM](https://www.openstreetmap.org/way/723930626), 협회 점과 72 m |
| Le Macchiole | 10.6117048, 43.2078087 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/le-macchiole/) | [OSM](https://www.openstreetmap.org/node/7796124485), 협회 점과 2 m |
| Chiappini | 10.6118703, 43.2095785 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/chiappini/) | [OSM](https://www.openstreetmap.org/node/7875000626), 협회 점과 86 m |
| Fornacelle | 10.5949137, 43.1766867 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/fornacelle/) | [OSM](https://www.openstreetmap.org/way/723929720), 협회 점과 125 m |
| Fattoria Casa di Terra | 10.5825581, 43.2184242 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/fattoria-casa-di-terra-podere-roseto/) | [OSM](https://www.openstreetmap.org/node/6910770947), 협회 점과 45 m |
| Mulini di Segalari | 10.626826, 43.173276 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/mulini-di-segalari/) | [OSM](https://www.openstreetmap.org/node/12403494301), 협회 점과 127 m |
| Terre del Marchesato | 10.5814214, 43.2148472 | `official-directory` | [협회](https://www.bolgheridoc.com/consorziati/terre-del-marchesato/) | [OSM](https://www.openstreetmap.org/node/14415574083), 협회 점과 45 m |

### 몬탈치노 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Altesino | 11.489913, 43.102393 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1393/altesino) | [OSM](https://www.openstreetmap.org/way/195437085), 협회 점과 30 m |
| Lisini | 11.47318, 42.99878 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1501/lisini) | [OSM](https://www.openstreetmap.org/relation/17376226), 협회 점과 27 m |
| Caparzo | 11.502028, 43.095906 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1417/caparzo) | [OSM](https://www.openstreetmap.org/way/595159495), 협회 점과 27 m |
| Argiano | 11.423046, 42.991459 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1394/argiano) | [OSM](https://www.openstreetmap.org/relation/17376879), 협회 점과 39 m |
| Castiglion del Bosco | 11.4172095, 43.080888 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1427/castiglion-del-bosco) | [OSM](https://www.openstreetmap.org/node/1025057219), 협회 점과 65 m |
| Ciacci Piccolomini d’Aragona | 11.51113, 42.989651 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1430/ciacci-piccolomini-d-aragona) | [OSM](https://www.openstreetmap.org/node/13470063183), 협회 점과 76 m |
| Col d’Orcia | 11.437795, 42.967302 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1432/col-d-orcia) | [OSM](https://www.openstreetmap.org/node/7796193787), 협회 점과 195 m |
| Fuligni | 11.505256, 43.057144 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1457/fuligni) | [OSM](https://www.openstreetmap.org/node/6854692995), 협회 점과 8 m |
| Val di Suga | 11.49663, 43.0732 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1568/val-di-suga) | [OSM](https://www.openstreetmap.org/way/1363879758), 협회 점과 22 m |
| Biondi-Santi | 11.503069, 43.044697 | `official-directory` | [협회](https://www.consorziobrunellodimontalcino.it/it/1403/biondi-santi-tenuta-greppo) | [OSM](https://www.openstreetmap.org/node/4456372490), 협회 점과 53 m |

### 몬테풀치아노 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Avignonesi | 11.9333088, 43.17355 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/avignonesi/) | [OSM](https://www.openstreetmap.org/node/4398880105), 협회 점과 4 m |
| Boscarelli | 11.8502569, 43.1057706 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/boscarelli/) | [OSM](https://www.openstreetmap.org/node/11786444848), 협회 점과 24 m |
| Poliziano | 11.8435713, 43.1349818 | `osm` | [협회](https://aziendeconsorziovinonobile.it/scheda/poliziano/) | [OSM](https://www.openstreetmap.org/node/760488098), 협회 점과 577 m |
| Contucci | 11.7814638, 43.0924645 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/contucci/) | [OSM](https://www.openstreetmap.org/node/5502082597), 협회 점과 18 m |
| Tenuta Valdipiatta | 11.8152672, 43.1128315 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/tenuta-valdipiatta/) | [OSM](https://www.openstreetmap.org/node/9161325364), 협회 점과 113 m |
| Vecchia Cantina di Montepulciano | 11.792466, 43.1120214 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/vecchia-cantina-di-montepulciano-soc-agr-cooperativa/) | [OSM](https://www.openstreetmap.org/node/277549862), 협회 점과 33 m |
| De’ Ricci | 11.7807201, 43.0935741 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/de-ricci/) | [OSM](https://www.openstreetmap.org/node/9741454917), 협회 점과 12 m |
| La Braccesca | 11.9549525, 43.1660687 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/la-braccesca/) | [OSM](https://www.openstreetmap.org/node/5771912105), 협회 점과 97 m |
| Icario | 11.7841387, 43.1102785 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/icario/) | [OSM](https://www.openstreetmap.org/node/760488096), 협회 점과 113 m |
| Dei | 11.8075294, 43.0927905 | `official-directory` | [협회](https://aziendeconsorziovinonobile.it/scheda/dei/) | 없음 |

### 발폴리첼라 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Giuseppe Quintarelli | 10.9468249, 45.5192564 | `official-directory` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/6555349985), 협회 점과 7 m |
| Tommaso Bussola | 10.9544278, 45.5321135 | `official-directory` | [협회](https://consorziovalpolicella.it/cantine/bussola-tommaso-ssa-di-bussola-paolo-giuseppe) | [OSM](https://www.openstreetmap.org/node/6555350085), 협회 점과 0 m |
| Le Ragose | 10.9591384, 45.5022868 | `osm` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/6555350086), 협회 점과 220 m |
| Le Salette | 10.8839338, 45.5432441 | `osm` | [협회](https://consorziovalpolicella.it/cantine/le-salette-di-scamperle-franco-e-figli-soc-agr-ss) | [OSM](https://www.openstreetmap.org/node/6563099304), 협회 점과 197 m |
| Roccolo Grassi | 11.1297389, 45.4767455 | `osm` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/6555294585), 협회 점과 634 m |
| Zýmē | 10.9010158, 45.5169822 | `official-directory` | [협회](https://consorziovalpolicella.it/cantine/az-agricola-zyme-di-celestino-gaspari-soc-agr) | [OSM](https://www.openstreetmap.org/node/6582704485), 협회 점과 0 m |
| Monte Dall’Ora | 10.9028564, 45.5066645 | `osm` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/6563206185), 협회 점과 744 m |
| Marion | 11.111523, 45.4586782 | `osm` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/6563080488), 협회 점과 287 m |
| Corte Rugolin | 10.9075597, 45.5223218 | `official-directory` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/7072162437), 협회 점과 0 m |
| Manara | 10.9136242, 45.5166552 | `official-directory` | [협회](https://consorziovalpolicella.it/cantine?vista=mappa) | [OSM](https://www.openstreetmap.org/node/5320742921), 협회 점과 0 m |

### 소아베 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Pieropan | 11.248592, 45.422301 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/pieropan-2/) | [OSM](https://www.openstreetmap.org/node/8488224660), 협회 점과 5 m |
| Suavia | 11.2547601, 45.4527333 | `osm` | [협회](https://www.ilsoave.com/produttori-soave/listing/suavia-2/) | [OSM](https://www.openstreetmap.org/node/4398508364), 협회 점과 139 m |
| Ca’ Rugate | 11.3001598, 45.4575573 | `osm` | [협회](https://www.ilsoave.com/produttori-soave/listing/ca-rugate-2/) | [OSM](https://www.openstreetmap.org/node/13272115052), 협회 점과 1009 m |
| Cantina del Castello | 11.249017, 45.421108 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/cantina-del-castello-2/) | [OSM](https://www.openstreetmap.org/node/11668837623), 협회 점과 11 m |
| La Cappuccina | 11.301503, 45.449993 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/la-capuccina-2/) | [OSM](https://www.openstreetmap.org/node/13272115056), 협회 점과 12 m |
| Monte Tondo | 11.25782, 45.40945 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/montetondo-2/) | [OSM](https://www.openstreetmap.org/node/4703972576), 협회 점과 84 m |
| I Stefanini | 11.298519, 45.450624 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/i-stefanini-2/) | [OSM](https://www.openstreetmap.org/node/13272441956), 협회 점과 4 m |
| Le Battistelle | 11.280445, 45.450693 | `official-directory` | [협회](https://www.ilsoave.com/produttori-soave/listing/le-battistelle-2/) | [OSM](https://www.openstreetmap.org/node/13272441957), 협회 점과 41 m |
| Balestri Valda | 11.2387747, 45.4506469 | `osm` | [협회](https://www.ilsoave.com/produttori-soave/listing/balestri-valda/) | [OSM](https://www.openstreetmap.org/node/4408352709), 협회 점과 1835 m |
| Sandro De Bruno | 11.3139456, 45.4554639 | `osm` | [협회](https://www.ilsoave.com/produttori-soave/listing/sandro-de-bruno-2/) | [OSM](https://www.openstreetmap.org/node/13272137677), 협회 점과 158 m |

### 코넬리아노 발도비아데네 (9곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Adami | 12.034043, 45.87807 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/adami/) | 없음 |
| Andreola | 12.0770766, 45.890445 | `osm` | [협회](https://www.prosecco.it/it/scheda-cantina/andreola/) | [OSM](https://www.openstreetmap.org/way/1110517862), 협회 점과 390 m |
| Bortolomiol | 11.9960601, 45.8997853 | `osm` | [협회](https://www.prosecco.it/it/scheda-cantina/bortolomiol/) | [OSM](https://www.openstreetmap.org/node/11880999069), 협회 점과 411 m |
| Col Vetoraz | 12.0323187, 45.9019474 | `osm` | [협회](https://www.prosecco.it/it/scheda-cantina/col-vetoraz/) | [OSM](https://www.openstreetmap.org/node/303116724), 협회 점과 263 m |
| Carpenè Malvolti | 12.3032717, 45.8908744 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/carpene-malvolti/) | [OSM](https://www.openstreetmap.org/way/98124831), 협회 점과 5 m |
| Mionetto | 11.9893635, 45.8969049 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/mionetto/) | [OSM](https://www.openstreetmap.org/node/3868646846), 협회 점과 40 m |
| Sorelle Bronca | 12.0444, 45.87791 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/sorelle-bronca/) | [OSM](https://www.openstreetmap.org/node/12258014269), 협회 점과 12 m |
| Bellenda | 12.290298, 45.95291 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/bellenda/) | [OSM](https://www.openstreetmap.org/node/4653374822), 협회 점과 76 m |
| Marsuret | 12.0635262, 45.9072554 | `official-directory` | [협회](https://www.prosecco.it/it/scheda-cantina/marsuret/) | [OSM](https://www.openstreetmap.org/node/12258000230), 협회 점과 113 m |

### 프란차코르타 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Guido Berlucchi | 10.0130602, 45.6208578 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/berlucchi-guido/) | [OSM](https://www.openstreetmap.org/node/4581022565), 협회 점과 8 m |
| Barone Pizzini | 10.0205429, 45.6336177 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/barone-pizzini/) | [OSM](https://www.openstreetmap.org/node/9248709570), 협회 점과 2 m |
| Bersi Serlini | 10.0223605, 45.6368141 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/bersi-serlini/) | [OSM](https://www.openstreetmap.org/node/7660325987), 협회 점과 23 m |
| Cavalleri | 9.9633859, 45.6070907 | `osm` | [협회](https://franciacorta.wine/it/cantine/cavalleri/) | [OSM](https://www.openstreetmap.org/node/9450431622) |
| Ferghettina | 9.9778314, 45.621576 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/ferghettina/) | [OSM](https://www.openstreetmap.org/node/5159276992), 협회 점과 21 m |
| Mosnel | 10.069788, 45.615569 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/mosnel/) | [OSM](https://www.openstreetmap.org/node/6484140778), 협회 점과 25 m |
| Monte Rossa | 10.0589425, 45.5725508 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/monte-rossa/) | [OSM](https://www.openstreetmap.org/way/1453132517), 협회 점과 101 m |
| Mirabella | 10.1143577, 45.6052366 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/mirabella/) | [OSM](https://www.openstreetmap.org/relation/15744547), 협회 점과 159 m |
| Ca’ del Bosco | 9.9882674, 45.5944223 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/ca-del-bosco/) | 없음 |
| Bellavista | 9.9770009, 45.6128939 | `official-directory` | [협회](https://franciacorta.wine/it/cantine/bellavista/) | [OSM](https://www.openstreetmap.org/way/156927423), 협회 점과 73 m |

### 알토 아디제 (10곳)

| 생산자 | 경도, 위도 | 좌표 출처 | 회원 근거 | OSM 대조 |
|---|---|---|---|---|
| Alois Lageder | 11.20982, 46.2881334 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/tenuta-alois-lageder) | [OSM](https://www.openstreetmap.org/node/8792057497) |
| Elena Walch | 11.2386495, 46.338633 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/elena-walch) | [OSM](https://www.openstreetmap.org/node/7858045368) |
| J. Hofstätter | 11.2395772, 46.3417144 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/tenuta-j-hofstatter) | [OSM](https://www.openstreetmap.org/way/373368552) |
| Kellerei Terlan | 11.2516606, 46.5307172 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/cantina-terlano) | [OSM](https://www.openstreetmap.org/way/51676862) |
| Kellerei Tramin | 11.2515585, 46.3452364 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/cantina-tramin) | [OSM](https://www.openstreetmap.org/way/237948092) |
| Colterenzio | 11.2885786, 46.4637835 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/cantina-colterenzio) | [OSM](https://www.openstreetmap.org/way/107422606) |
| Kellerei St. Michael-Eppan | 11.2687199, 46.4523261 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/cantina-produttori-san-michele-appiano) | [OSM](https://www.openstreetmap.org/way/106495499) |
| Manincor | 11.2555673, 46.3912659 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/manincor) | [OSM](https://www.openstreetmap.org/way/165769540) |
| Tiefenbrunner | 11.2130006, 46.3009563 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/tenuta-tiefenbrunner-schlosskellerei-turmhof) | [OSM](https://www.openstreetmap.org/way/374341966) |
| Franz Haas | 11.2880962, 46.3220065 | `osm` | [협회](https://www.vinialtoadige.com/it/viticoltori/franz-haas) | [OSM](https://www.openstreetmap.org/way/109938127) |

## 넣지 않은 후보

- Tenuta Argentiera: 협회 점과 OSM 객체가 1.5 km 떨어져 있다.
- Corte Sant’Alda, Marchesi Fumanelli: 협회 점과 OSM 객체가 각각 1.4 km, 0.7 km 다르고 생산자 사이트가 열리지 않아 주소로 가리지 못했다.
- Buglioni: 협회 점은 Pescantina의 물류·사무실이다. 와이너리는 Via Campagnole 55다.
- Salcheto: 협회 점과 OSM 객체(숙소)가 0.5 km 다르다.
- Villa Sandi: 본사가 산지 경계에서 약 3 km 밖이다.

## 에트나: 12곳 추가 (104 → 116/150)

출처는 [에트나 DOC 협회의 와이너리 지도](https://maps.etnadoc.vorya.it/)다. 화면에 협회 저작권 표기가 있고, 항목마다 좌표와 그 근거(협회가 2026-11-18에 확인한 Google Maps 핀)를 공개한다. 12월 24일 조사는 이 지도에 경계 자료가 없다는 점만 확인했다. 기존 좌표가 있는 생산자 29곳과 비교하면 차이의 중앙값은 0 m, 80%가 86 m 이내다. 일부 기존 좌표도 Google Maps에서 왔으므로 완전히 독립된 대조는 아니다.

| 생산자 | 경도, 위도 | 협회 지도 항목 | 비고 |
|---|---|---|---|
| TERRE DI NUNA | 15.112759, 37.743259 | Terre di Nuna (#70) |  |
| ORO D’ETNA | 15.095017, 37.701851 | Oro dell'Etna (#29) | 매장(Via S. Giacomo 135)이 아니라 Il Parco다. |
| DISTILLERIA GIOVI | 14.9844428, 37.850168 | DISTILLERIA GIOVI (#84) | Valdina 증류소가 아니라 Randazzo 양조장이다. 근사 DOC 개요에서 약 1.6 km 밖이다. |
| SANTA MARIA LA NAVE | 15.0794391, 37.6577212 | Soc. Agr. Santa Maria La Nave di Sonia Spadaro – Società Semplice (#48) |  |
| NERI | 15.12662, 37.826822 | NERI (#85) | 핀은 Villa Neri다. 생산자 사이트가 자기 리조트로 소개한다. |
| TERRAZZE DELL’ETNA | 14.9814325, 37.8652833 | TERRAZZE DELL'ETNA (#21) |  |
| PALMENTO CARRANCO | 15.0756623, 37.8944814 | PALMENTO CARRANCO (#89) | 핀은 Villa dei Baroni다. 생산자 사이트가 자기 와인 리조트로 소개한다. |
| FIRRIATO | 15.0622074, 37.8817858 | FIRRIATO- CAVANERA ETNEA RESORT E WINE EXPERIENCE (#1) | Paceco 본사가 아니라 에트나의 Cavanera Etnea다. |
| COTTANERA | 15.029575, 37.886166 | COTTANERA (#5) |  |
| TENUTE ORESTIADI | 15.1539811, 37.7928386 | LA GELSOMINA DI COLOMBO MARIA ADALGISA (#15) | 에트나 사업장 La Gelsomina다. 항목의 이메일이 tenuteorestiadi.it이다. |
| ANTICHI VINI DI SICILIA | 15.1469262, 37.7967709 | VINI LIZZIO (#43) | 항목의 웹사이트가 생산자 사이트와 같다. |
| MADAUDO | 14.9678525, 37.8774822 | CAMPORE' (#33) | 에트나 사업장 Camporè다. 생산자 사이트의 좌표(37.874051, 14.968163)와는 약 0.4 km 다르다. |

## 남은 공백

**에트나 34곳:** SCIARE DELL’ALBA, ALFIO COSENTINO, FRANCICA NAVA DI BONDIFÈ, TERRE DI GIURFO, GL, JUDEKA, IDDA, ETNA BARRUS, PATRÌ, TENUTA INCARROZZA, FEDERICO CURTAZ, GULFI, NATURA DIVINA, BERDIVINO, CANTINE DON SARO, TENUTA BENEDETTA, TENUTA VINCA, TENUTA BASTONACA, STAGNITTA, LE FONTI, AZIENDA AGRICOLA SICILIANO, PIANO DEI DAINI, PAPA MARIA, MONTELEONE, AZIENDA AGRICOLA GRASSO SALVATORE, NICOLAGUMINA, MASSERIA DEL PINO, STATELLA, SETTESOLI, GIOVANNI ROSSO, CANTINA BATTIATI, SPUCHES, PALMENTO DI LEVANTE, AYUNTA.

- Giovanni Rosso: 협회 항목 안에서 저장된 좌표와 지도 링크의 핀이 약 0.5 km 다르다.
- Ayunta: 사이트의 좌표는 주소가 "95036 Randazzo"뿐인 시내 대표점이다.
- Berdivino: 협회 지도에는 Tenute Ballasanti만 있고, 두 이름의 관계를 생산자 자료에서 확인하지 못했다.
- 나머지는 협회 지도에 없고, 이름이 맞는 OSM 와이너리 객체도 찾지 못했다. OSM의 Parco Statella(숙소)와 Masseria Incarrozza(용도 없는 건물)는 생산자와의 관계를 확인하지 못해 쓰지 않았다. 주소별 보류 근거는 [12월 24일 문서](etna-chianti-sources-2026-12-24.md)에 있다.

**키안티 클라시코 5곳:** Castello di Lucignano, L’Acero, Poggio Niccolini, Innesto - Sofia Ricasoli (Ricasoli Distribuzione), Jurij Fiore & Figlie.

- Castello di Lucignano: 협회 페이지의 주소 칸이 비어 있고 새로 적힌 `castellodilucignano.com`은 서버 기본 화면이다. 같은 이름의 [OSM 건물](https://www.openstreetmap.org/way/577565155)이 있으나 이 생산자의 것인지 확인할 자료가 없다.
- 나머지 4곳은 12월 24일의 보류 근거가 그대로다.

에트나 법정 DOC 경계, Contrada 115곳, 명명 밭 경계(에트나 11곳, 키안티 6곳)도 그대로 미확보다.

## 타일

생산자 핀은 `/api/producers`로 제공한다. PMTiles를 다시 만들지 않았고 R2 업로드도 필요 없다.

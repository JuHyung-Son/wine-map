# 에트나 생산자 주소 대조 (2026-12-18)

[12월 17일 대조](etna-producers-2026-12-17.md)에서 보류한 52곳을 다시 확인해 5곳의 주소점을 추가했다. 위치가 있는 생산자는 150곳 중 98곳에서 103곳으로 늘었다. 이 점은 생산자가 공개한 연락처 또는 사업장 주소다. 양조장 출입구, 밭, 소유지나 DOC 경계를 나타내지 않는다.

## 좌표 출처와 대조 기준

12월 17일과 같은 기준을 썼다. 2026-12-18에 [ANNCSU Indirizzi Sicilia](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_SICI)(Agenzia delle Entrate / Istat, [CC BY 4.0](https://www.dati.gov.it/node/view-dataset/dataset?id=c069fc68-1d79-4eb4-a01f-c78da6bd053f))를 다시 내려받았다. ZIP의 SHA-256 `4ee847b484e70e78a22c1bcfd7141c62860e40f7dea7314fbd24fdbc37457363`과 `INDIR_SICI_20261201.csv`가 전날과 같다. 행정 코드는 [ISTAT 코무네 목록](https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.csv)으로 확인했다.

생산자 공식 사이트에 공개된 주소의 `CODICE_COMUNE`, `ODONIMO`, `CIVICO`가 접근점 하나와만 일치하고 좌표가 있을 때 채택했다. 같은 번지에 접미사가 붙은 행이 있으면 보류했다. 도로명은 대소문자·악센트·구두점과 `F.lli`→`FRATELLI` 같은 약어 펼침만 맞췄다. 펼친 결과가 해당 코무네에 하나뿐일 때만 인정했다. 이 판정 규칙으로 12월 17일의 채택 6곳과 접미사 보류 2곳(Statella, Santa Maria La Nave)을 다시 돌려 같은 결과가 나오는 것을 확인했다.

출처 링크는 모두 2026-12-18에 조회했다. 현재 사이트가 열리지 않아 웹 아카이브에만 남은 주소, 상업 디렉터리, 지도 서비스의 좌표는 쓰지 않았다.

## 채택한 주소점 5곳

| 생산자와 공식 연락처 | 주소 | 코무네 코드 | PROGRESSIVO_ACCESSO | METODO | 경도, 위도 |
|---|---|---|---:|---:|---|
| [Monaci delle Terre Nere](https://monacidelleterrenere.it/it/) | Via Monaci 82, Zafferana Etnea | M139 | 27063203 | 4 | 15.1124, 37.6766422 |
| [Vita Nova](https://vitanovaetna.it/contatti/) | Via Castiglione 21, Passopisciaro, Castiglione di Sicilia | C297 | 28803721 | 4 | 15.0384748, 37.8704623 |
| [Caruso](https://carusowine.it/) | Via F.lli Gemmellaro 74, Nicolosi | F890 | 28860638 | 4 | 15.0281485, 37.6173532 |
| [Vino Nibali](https://www.vinonibali.it/contattaci/) | Via Varese 3, Catania | C351 | 3706182 | 3 | 15.0664723, 37.521856 |
| [Di Francesco](https://vinidifrancesco.com/contatti) | Via Duca Degli Abruzzi 32, Randazzo | H175 | 27085526 | 4 | 14.9448543, 37.8788599 |

- Monaci delle Terre Nere: `www` 주소는 준비 중 안내만 보인다. `www` 없는 도메인의 공식 사이트에서 하단과 schema.org 법인 주소가 같다. 사이트 주소도 이 페이지로 바꿨다.
- Vita Nova: 협회 페이지에 내용이 없다. 생산자 사이트의 연락처, 이용 약관, 반품 주소가 같다. ANNCSU의 `LOCALITA'`도 PASSOPISCIARO다.
- Caruso: `www` 인증서 오류는 그대로지만 `www` 없는 사이트는 열린다. 하단에 P.IVA, REA와 함께 주소가 있다.
- Vino Nibali: 등록된 `vinonibali.com`은 DNS가 없다. 같은 이름의 가족 사이트 `vinonibali.it`의 연락처와 schema.org 주소가 Catania의 연락처다. Cantine di Nessuno처럼 Catania 연락처로 기록했다. 사이트 주소를 새 도메인으로 바꿨다.
- Di Francesco: 연락처는 스크립트로 그려진다. 브라우저로 연 페이지에 "Azienda Agricola Di Francesco Antonino Claudio, Via Duca Degli Abruzzi n. 32, 95036 Randazzo"만 있다.

## 보류한 47곳

### 주소는 확인했지만 기준을 넘지 못한 곳

| 출처 | 보류 근거 |
|---|---|
| [Statella](https://www.famigliastatella.com/contatti/) | C297 Via Gullotto Mariano 34에 접미사 36인 28813386이 함께 있다. |
| [Santa Maria La Nave](https://www.santamarialanave.com/contatti/) | C351 Via Sebastiano Catania 137에 접미사 A, B, C, 1, 2, 3이 있다. |
| [Piano dei Daini](https://www.tenutebosco.com/contatti/) | 등록 링크가 Tenute Bosco다. San Gregorio di Catania의 Via F. Magellano 8에 해당하는 Via Ferdinando Magellano 8에 8/A가 함께 있다. |
| [Papa Maria](https://www.cuoredimarchesa.it/contatti/) | 본문은 Via Magenta 9(C297 접근점 28794168과 일치)지만 같은 페이지의 지도 검색어는 Traversa I Magenta 9다. 생산자 자료가 서로 달라 보류했다. |
| [Oro d’Etna](https://orodetna.it/privacy-policy/) | Via S. Giacomo 135가 개인정보처리방침의 회사 주소로도 나오지만, 연락처 페이지는 이를 양봉장으로 구분한다. 12월 17일 판단을 유지했다. |
| [Tenuta Incarrozza](https://tenutaincarrozza.it/privacy-policy/) | 번지가 있는 주소는 Misterbianco 등기 주소뿐이다. 사업장 C.da Incarrozza는 `s.n.`이다. 근처 등기 주소만 있는 경우의 선례가 없어 보류했다. |
| [Berdivino](https://tenuteballasanti.it/) | 협회는 Berdivino를 Tenute Ballasanti 페이지의 이탈리아어판으로 연결한다. Ballasanti의 Giarre 주소는 일치하지만 생산자 자료에서 두 이름의 관계를 확인하지 못했다. `berdivino.com`은 와인과 무관한 페이지다. |
| [Tenute Orestiadi](https://tenuteorestiadi.it/contatti/) | Presa의 Via San Giovanni Bosco에 번지가 없다. 번지 26은 P.IVA가 다른 La Gelsomina 숙소 사이트에만 있다. |
| [Patrì](https://www.cantinepatri.it/), [Firriato](https://firriato.it/tenute/etna-vini-vigneti/), [Tenuta Vinca](https://www.tenutetozzi.it/contatti/), [Madaudo](https://camporewine.it/privacy-policy/), [Cottanera](https://cottanera.it/privacy-policy/) | 번지가 있는 주소는 Riesi, Paceco, Palermo, Messina의 회사·등기·마케팅 사무실이다. 에트나 사업장은 번지가 없다. Cottanera의 Strada Provinciale 89는 등록부에 없다. |
| [Nicola Gumina](https://www.nicolagumina.it/it/contatti) | 번지가 있는 주소는 시음실이다. |
| [Sciare dell’Alba](https://vinielisabettaabrami.it/), [Etna Barrus](https://www.etnabarrus.com/) | 현재 사이트는 HTTP/2 오류로 열리지 않는다. Catania 주소(Piazza Giovanni Falcone 3, Corso Italia 104)는 웹 아카이브에만 남아 있어 현재 공개 주소로 보지 않았다. |
| [GL](https://cantinalisciandrello.com/), [Judeka](https://www.judeka.com/) | 만료되거나 설치 화면만 나오는 도메인이다. 아카이브의 주소도 San Giuseppe Jato와 Caltagirone이고 번지나 좌표가 없다. |
| [Idda](http://www.idda.it/), [Tenuta Benedetta](https://www.tenutabenedetta.it/it/contatti/), [Giovanni Rosso](https://www.giovannirosso.com/it/dove-siamo-contatti/) | 번지가 있는 주소는 Piemonte와 Toscana에 있다. |
| [Distilleria Giovi](https://www.distilleriagiovi.it/contattaci/) | Valdina의 Via Valdina 30과 등록부의 Via Andrea Valdina는 도로명이 다르다. |

### 번지가 없는 곳

| 출처 | 확인한 범위 |
|---|---|
| [Terre di Giurfo](https://www.terredigiurfo.it/), [Masseria del Pino](https://www.masseriadelpino.it/privacy-policy/), [Neri](https://www.neriagricola.com/page/contatti) | Contrada Giurfo, Contrada Pino, C.da Arrigo 모두 `s.n.c.`다. Neri는 `neriagricola.com`으로 옮겼다. |
| [Tenuta Bastonaca](https://www.tenutabastonaca.it/contatti/), [Palmento Carranco](https://www.palmentocarranco.com/note-legali/), [Monteleone](https://www.monteleonetna.com/contatti-2/), [Ayunta](https://www.ayunta.it/), [Terrazze dell’Etna](https://www.terrazzedelletna.it/contatti/), [Gulfi](https://www.gulfi.it/it/degustazioni) | Bastonaca, Carranco, Sciambro, Calderara, Bocca d’Orzo, Patria 지명만 있다. |
| [Azienda Agricola Siciliano](https://www.vinisiciliano.it/), [Settesoli](https://www.cantinesettesoli.it/privacy-policy/) | SS120, SS115 국도 번호만 있다. |
| [Cantine Don Saro](https://www.cantinedonsaro.com/la-cantina/), [Antichi Vini di Sicilia](https://antichivinidisicilia.it/contatti/), [Pennisi](https://www.vinipennisi.com/en), [Cantina Battiati](https://www.facebook.com/cantinabattiati/about) | Linguaglossa, Presa, Castiglione di Sicilia까지만 있다. Battiati가 연결한 사이트는 DNS가 없다. |
| [Federico Curtaz](https://federicocurtaz.it/) | 하단에 P.IVA만 있고 연락처 페이지는 테마 견본 문구다. |

### 공식 출처를 찾지 못한 곳

[Terre di Nuna](https://thewinesofetna.com/producers/terre-di-nuna/), [Alfio Cosentino](https://thewinesofetna.com/producers/alfio-cosentino/), [Francica Nava di Bondifè](https://thewinesofetna.com/producers/francica-nava-di-bondife/), [Natura Divina](https://thewinesofetna.com/producers/natura-divina/), [Stagnitta](https://thewinesofetna.com/producers/stagnitta/), [Le Fonti](https://thewinesofetna.com/producers/le-fonti/), [Azienda Agricola Grasso Salvatore](https://thewinesofetna.com/producers/azienda-agricola-grasso-salvatore/), [Spuches](https://thewinesofetna.com/producers/spuches/), [Palmento di Levante](https://thewinesofetna.com/producers/palmento-di-levante/)의 협회 페이지에는 협회 주소 Via G. Mazzini 5만 있다. 생산자 사이트나 주소를 공개한 공식 소셜 계정을 찾지 못했다. 검색에 나온 주소는 상업 디렉터리, 수입사, 지도 서비스의 것이라 쓰지 않았다.

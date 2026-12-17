# 에트나 생산자 주소 대조 (2026-12-17)

`2cce055`에서 위치가 없던 생산자 58곳 중 6곳의 주소점을 추가했다. 위치가 있는 생산자는 150곳 중 92곳에서 98곳으로 늘었다. 이 점은 생산자가 공개한 연락처 또는 사업장 주소다. 양조장 출입구, 밭, 소유지나 DOC 경계를 나타내지 않는다.

## 좌표 출처와 대조 기준

2026-12-17에 [Agenzia delle Entrate / Istat의 ANNCSU Indirizzi Sicilia](https://anncsu.open.agenziaentrate.gov.it/age-inspire/opendata/anncsu/getds.php?INDIR_SICI)를 내려받았다. [공식 배포 목록](https://www.dati.gov.it/node/view-dataset/dataset?id=c069fc68-1d79-4eb4-a01f-c78da6bd053f)의 해당 CSV 이용 조건은 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)이다. ZIP의 SHA-256은 `4ee847b484e70e78a22c1bcfd7141c62860e40f7dea7314fbd24fdbc37457363`이다.

[ISTAT 코무네 목록](https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.csv)으로 행정 코드를 확인했다. `INDIR_SICI_20261201.csv`에서 `CODICE_COMUNE`, `ODONIMO`, `CIVICO`가 일치하는 행이 하나이고 좌표가 있는 경우만 채택했다. 같은 번지에 접미사가 다른 행도 있으면 보류했다. `COORD_X_COMUNE`, `COORD_Y_COMUNE`의 소수점 쉼표만 점으로 바꿨다. [필드 정의](https://www.anncsu.gov.it/.allegati/metadata_indirizzario.json)에 따르면 `METODO` 3과 4는 지리 데이터베이스에서 간접 취득한 값이다. 추정 정확도는 각각 5m 미만과 5m 이상이다.

아래 링크는 모두 같은 날 조회했다. 생산자 사이트와 협회 회원 페이지는 이름과 연락처 대조용이다. 별도 좌표 재배포 허락을 확인하지 못한 지도나 길 안내 좌표는 사용하지 않았다.

## 채택한 주소점 6곳

| 생산자와 공식 연락처 | 주소 | 코무네 코드 | PROGRESSIVO_ACCESSO | METODO | 경도, 위도 |
|---|---|---|---:|---:|---|
| [Eduardo Torres Acosta](https://eduardotorresacosta.com/) | Contrada Santo Spirito 1, Passopisciaro, Castiglione di Sicilia | C297 | 28882633 | 4 | 15.0308583, 37.8736159 |
| [Contino Maria](https://aziendaagricolacontino.it/) | Via Torrente Monte Gorna 10, Viagrande | L828 | 27062161 | 4 | 15.0858356, 37.6445257 |
| [Tenute Mannino di Plachi](https://tenutemannino.com/contatti/) | Via Sciarelle 32, Viagrande | L828 | 27117850 | 4 | 15.102068, 37.620356 |
| [Cantine di Nessuno](https://www.cantinedinessuno.it/) | Via Raffineria 52, Catania | C351 | 3726152 | 3 | 15.0986845, 37.5105507 |
| [Az. Agr. Vincenzo Trigona](http://www.aziendeagricoletrigona.it/) | Via Nino Martoglio 12, San Gregorio di Catania | H940 | 27058516 | 4 | 15.1114094, 37.5703177 |
| [Valenti](https://cantinevalenti.it/contatti/) | Via Roma 42, Passopisciaro, Castiglione di Sicilia | C297 | 28735608 | 4 | 15.0374339, 37.8715867 |

Contino Grazia Maria는 Catania의 등기 주소 대신 `Sede operativa`를 사용했다. Mannino의 세 사업장 중 Le Sciarelle은 [회사 개인정보처리방침](https://www.iubenda.com/privacy-policy/21354982)의 사업자 주소와도 일치한다. Cantine di Nessuno는 회사 연락처다. Trigona는 번지가 없는 Primosole 사업장과 구분한 연락처다. Valenti는 등록부의 `LOCALITA'`도 PASSOPISCIARO다.

## 보류한 52곳

### 번지나 장소의 용도를 구분해야 하는 곳

| 출처 | 보류 근거 |
|---|---|
| [Statella](https://www.famigliastatella.com/contatti/) | C297 Via Gullotto Mariano 34에 접근점 28813369와 접미사 36인 28813386이 있다. |
| [Santa Maria La Nave](https://www.santamarialanave.com/) | C351 Via Sebastiano Catania 137에 접미사 없는 3802076 외에 A, B, C, 1, 2, 3이 있다. |
| [Oro d’Etna](https://orodetna.it/contatti/) | Via S. Giacomo 135는 양봉장, Via Rocca d’Api 88은 포도밭 방문 주소다. |
| [Nicola Gumina](https://www.nicolagumina.it/it/contatti) | Via San Basilio 5는 시음실이다. 양조장 주소 Contrada Piano Filici에는 번지가 없다. |
| [Distilleria Giovi](https://www.distilleriagiovi.it/contattaci/) | Valdina의 Via Valdina 30과 등록부의 Via Andrea Valdina 30은 도로명이 다르다. |
| [Patrì](https://www.cantinepatri.it/) | Via Lombardia 1은 Riesi의 회사 연락처다. |
| [Tenuta Vinca](https://www.tenutetozzi.it/contatti/) | Via Enrico Albanese 114는 Palermo의 법인 주소다. Moganazzi와 Terremorte에는 번지가 없다. |
| [Firriato](https://firriato.it/contatti/) | Via Trapani 4는 Paceco의 등기 주소다. |
| [Cottanera](https://cottanera.it/) | Strada Provinciale 89는 도로 번호와 번지를 구분할 수 없다. Messina의 Via XXVII Luglio 34는 마케팅 사무실이며 등록부에 좌표가 없다. |
| [Madaudo](https://camporewine.it/contatti/) | Contrada San Lorenzo에 번지가 없다. [Messina 등기 주소](https://camporewine.it/privacy-policy/) Viale San Martino 116의 등록부 좌표도 비어 있다. |
| [Sciare dell’Alba](https://vinielisabettaabrami.it/privacy-policy/), [Tenuta Benedetta](https://www.tenutabenedetta.it/it/contatti/), [Giovanni Rosso](https://www.giovannirosso.com/it/dove-siamo-contatti/) | 확인한 번지는 각각 Brescia, Arezzo, Cuneo 지역이다. |

### 번지까지 확인하지 못한 곳

| 출처 | 확인한 범위 |
|---|---|
| [Terre di Giurfo](https://www.terredigiurfo.it/), [Masseria del Pino](https://www.masseriadelpino.it/) | Contrada Giurfo와 Contrada Pino 모두 `s.n.c.`로 표기했다. |
| [Tenuta Bastonaca](https://www.tenutabastonaca.it/), [Palmento Carranco](https://www.palmentocarranco.com/), [Monteleone](https://www.monteleonetna.com/), [Ayunta](https://www.ayunta.it/) | 각각 Bastonaca, Carranco, Sciambro, Calderara 지명만 확인했다. |
| [Azienda Agricola Siciliano](https://www.vinisiciliano.it/), [Settesoli](https://www.cantinesettesoli.it/contatti/) | SS120, SS115는 국도 번호다. |
| [Cantine Don Saro](https://www.cantinedonsaro.com/), [Antichi Vini di Sicilia](https://antichivinidisicilia.it/contatti/), [Pennisi](https://www.vinipennisi.com/en) | 각각 Linguaglossa, Presa, Castiglione di Sicilia까지만 확인했다. |
| [Piano dei Daini](https://www.facebook.com/tenutebosco/), [Cantina Battiati](https://www.facebook.com/cantinabattiati/) | 공개 페이지 제목에 Castiglione di Sicilia만 나왔다. |
| [Gulfi](https://www.gulfi.it/it), [Monaci delle Terre Nere](https://www.monacidelleterrenere.it/) | 응답 본문에서 생산자 주소를 확인하지 못했다. Monaci는 사이트 준비 안내만 표시했다. |

### 등록된 사이트에서 연락처를 읽지 못한 곳

- [GL](https://cantinalisciandrello.com/)은 만료 도메인으로 이동했다. [Berdivino](https://www.berdivino.com/)는 와인과 무관한 페이지였다.
- [Judeka](https://www.judeka.com/), [Tenute Orestiadi](https://www.tenuteorestiadi.it/etna-la-gelsomina/), [Di Francesco](https://www.vinidifrancesco.com/)는 HTTP 403, [Federico Curtaz](https://www.federicocurtaz.it/it/homepage)는 406, [Etna Barrus](https://www.etnabarrus.com/)는 500, [Neri](https://www.nerietna.com/agricoltura-dell-etna/)는 526을 반환했다.
- [Tenuta Incarrozza](https://www.incarrozzavini.com/)와 [Vino Nibali](https://www.vinonibali.com/)는 연결에 실패했다. [Caruso](https://www.carusowine.it/)는 TLS 오류가 났다. [Terrazze dell’Etna](https://www.terrazzedelletna.it/contatti/)는 스크립트만 반환했다.

### 협회 회원 페이지에 생산자 주소가 없는 곳

58곳의 협회 페이지에서 공통 하단의 Via G. Mazzini 5는 협회 주소다. 다음 12곳은 등록된 출처에서 생산자별 번지를 찾지 못했다.

[Terre di Nuna](https://thewinesofetna.com/producers/terre-di-nuna/), [Alfio Cosentino](https://thewinesofetna.com/producers/alfio-cosentino/), [Francica Nava di Bondifè](https://thewinesofetna.com/producers/francica-nava-di-bondife/), [Idda](https://thewinesofetna.com/producers/idda/), [Vita Nova](https://thewinesofetna.com/producers/vita-nova/), [Natura Divina](https://thewinesofetna.com/producers/natura-divina/), [Stagnitta](https://thewinesofetna.com/producers/stagnitta/), [Le Fonti](https://thewinesofetna.com/producers/le-fonti/), [Papa Maria](https://thewinesofetna.com/producers/papa-maria/), [Azienda Agricola Grasso Salvatore](https://thewinesofetna.com/producers/azienda-agricola-grasso-salvatore/), [Spuches](https://thewinesofetna.com/producers/spuches/), [Palmento di Levante](https://thewinesofetna.com/producers/palmento-di-levante/).

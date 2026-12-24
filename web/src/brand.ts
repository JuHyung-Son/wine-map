import { LANGUAGES, translate, type Locale } from "./locale";
/** Service identity, shared by the map, the pages and the footer. */
export const BRAND = {
  name: "WineGIS",
  tagline: "와인 산지 지도",
  /** <title> of the homepage after "WineGIS · "; the header tag above stays short. */
  homeTitle: "3D 와인 산지 지도",
  made: "Made in Seoul with ♥",
  description: "부르고뉴·보르도·샴페인·론·바롤로·나파 등 세계 와인 산지를 3D 지도에서 원산지 경계, 지형, 생산자, 등급과 함께 탐색합니다.",
  year: 2026,
};

/** B2B page for the UI language. English lives at the unprefixed path, like the info pages. */
export const businessHref = (locale: Locale) => locale === "en" ? "/business" : `/${locale}/business`;
export const BUSINESS_PAGES = (Object.keys(LANGUAGES) as Locale[]).map(lang => ({ lang, path: businessHref(lang) }));
/** Language of a business page path, or undefined for any other path. */
export const businessLang = (path: string) => BUSINESS_PAGES.find(page => page.path === path)?.lang;

export const fullTitle = (page?: string) => (page ? `${translate(page)} · ${BRAND.name}` : `${BRAND.name} · ${translate(BRAND.homeTitle)}`);

/** Every data source on the map: [name, what it provides, licence, url]. */
export const SOURCES: [string, string, string, string][] = [
  ["Simone Popov and Ben Baranowski · Galicia V.2", "갈리시아 전문가 노트, DO 네 곳과 서브존의 참고 경계", "게재 허락", "https://b2w.wine"],
  ["Ministerio de Agricultura, Pesca y Alimentación (MAPA)", "Rías Baixas DO 외곽 · 2014년 자료 가공", "CC BY 4.0", "https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"],
  ["TTB AVA Map Explorer", "나파·윌래밋 AVA 참고 경계", "CC0", "https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer"],
  ["Landwirtschaftskammer Rheinland-Pfalz · Weinlagen (2021-10-06)", "독일 라인란트-팔츠에 등록된 밭을 산지별로 감싸 지도용으로 단순화한 외곽선", "dl-de/by-2-0", "https://www.govdata.de/dl-de/by-2-0"],
  ["Land Niederösterreich – data.noe.gv.at · Weinbau Rieden", "니더외스터라이히주 공식 단일 포도밭 경계를 지도용으로 단순화", "CC BY 4.0", "https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476"],
  ["© Amt der Burgenländischen Landesregierung · Weinbauriede Burgenland", "부르겐란트주 공식 단일 포도밭 경계를 지도용으로 단순화", "CC BY 4.0", "https://geometadatensuche.inspire.gv.at/metadatensuche/srv/api/records/0d85d834-248b-41d6-b645-b95f57b1e2b3"],
  ["Direção-Geral do Território (DGT) · CAOP2025", "포르투갈 원산지와 하위 구역의 참고 경계를 지도용으로 합치고 단순화", "CC BY 4.0", "https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop"],
  ["Instituto Nacional de Estadísticas (INE, Chile) · Censo 2017, comunas · chilemapas", "칠레 와인 산지(DO)를 이루는 코무나 경계를 합치고 단순화", "CC BY-SA 4.0", "https://github.com/pachadotdev/chilemapas"],
  ["FUENTE: Instituto Geográfico Nacional de la República Argentina · SIG 250", "아르헨티나 와인 산지(IG)를 이루는 주와 데파르타멘토 경계를 합치고 단순화", "IGN terms of use", "https://www.ign.gob.ar/descargas/Terminos-y-condiciones-de-uso-IGN.pdf"],
  ["LINZ NZ Gazetteer", "뉴질랜드 와인 GI 이름을 놓은 지명 위치", "CC BY 4.0", "https://gazetteer.linz.govt.nz/"],
  ["Toitū Te Whenua LINZ · Elevation", "뉴질랜드 LiDAR 1 m·8 m 고도 자료를 3D 지형용으로 재표본화", "CC BY 4.0", "https://github.com/linz/elevation"],
  ["GeoNames", "남아프리카공화국 Wine of Origin 이름을 놓은 지명 위치", "CC BY 4.0", "https://www.geonames.org/"],
  ["Candiago et al. 2022 · EU wine PDO inventory", "독일·오스트리아·이탈리아 원산지의 시·읍·면 단위 참고 경계를 지도용으로 단순화", "CC BY 4.0", "https://doi.org/10.1038/s41597-022-01513-0"],
  ["Regione Toscana · ARTEA · Vigneti 2025", "토스카나 포도 재배 필지(2025년 등록부)를 좌표 변환하고 지도용으로 단순화", "CC BY", "https://dati.toscana.it/dataset/vigneti-regione-toscana"],
  ["IFAP · iSIP 2026", "포르투갈 포도 재배 필지(2026년, 작물 코드 34)를 좌표 변환하고 지도용으로 단순화", "CC BY 4.0", "https://www.ifap.pt/isip/ows/"],
  ["California Department of Water Resources · Statewide Crop Mapping 2023 · Land IQ", "캘리포니아 포도 재배 필지(2023년 원격탐사 토지 이용 자료)를 좌표 변환하고 지도용으로 단순화", "공개 자료 · 라이선스 미표기", "https://data.cnra.ca.gov/dataset/statewide-crop-mapping"],
  ["Regione Toscana · Zone di produzione vini", "토스카나 와인 원산지 경계를 지도용으로 단순화", "CC BY 4.0", "https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip"],
  ["Regione Piemonte · Aree di produzione vini DOC e DOCG", "피에몬테 와인 원산지 경계를 지도용으로 단순화", "CC BY 4.0", "https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67"],
  ["Provincia autonoma di Bolzano", "알토 아디제 원산지와 UGA 경계를 지도용으로 단순화", "CC0", "https://geoservices6.civis.bz.it/geoserver/p_bz-Agriculture/ows"],
  ["UC Davis Library · American Viticultural Areas Project", "나파·소노마·윌래밋 외 미국 AVA 참고 경계를 지도용으로 단순화", "CC0 1.0", "https://github.com/UCDavisLibrary/ava"],
  ["Geographical Indications of Australia, © Wine Australia", "호주 와인 산지의 공식 지리적 표시(GI) 경계를 지도용으로 단순화", "CC BY 4.0", "https://services6.arcgis.com/s8j6JbJJCqmhNgh7/ArcGIS/rest/services/Wine_Geographical_Indications_Australia/FeatureServer"],
  ["USGS 3DEP", "미국 지표 고도 약 10 m; 재투영·보간한 3D 및 100 m 표본 통계", "Public domain", "https://www.usgs.gov/3d-elevation-program"],
  ["USGS The National Map / USDA NAIP", "미국 배경 지도·항공사진", "Public domain", "https://www.usgs.gov/the-national-map-data-delivery"],
  ["INAO", "AOC 밭 경계(부르고뉴·보르도), 등급", "Licence Ouverte 2.0", "https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"],
  ["IGN Géoplateforme", "항공사진, Plan IGN 지도, 건물 높이, 하천(BD TOPO), 고도(RGE ALTI)", "Licence Ouverte 2.0", "https://geoservices.ign.fr/"],
  ["Etalab · 지적(PCI)", "리외디 경계와 이름", "Licence Ouverte 2.0", "https://cadastre.data.gouv.fr/"],
  ["BRGM BD Charm-50", "지표 지질(토양 레이어)", "Licence Ouverte 2.0", "https://infoterre.brgm.fr/"],
  ["Geological Survey of South Australia · SARIG SA Geology 1:100,000", "애들레이드 힐스와 맥라렌 베일의 지표 지질(토양 레이어), 산지 경계에 맞춰 잘라내고 단순화", "CC BY 4.0", "https://sarigdata.pir.sa.gov.au/geoserver/wfs?service=WFS&request=GetCapabilities"],
  ["Base Adresse Nationale", "도멘·샤토 주소 좌표", "Licence Ouverte 2.0", "https://adresse.data.gouv.fr/"],
  ["Napa County PBES", "나파 와이너리 등록 위치", "PDDL 1.0", "https://napacounty.maps.arcgis.com/home/item.html?id=2db1acd33d2e4187b5ff44310ca3983d"],
  ["Wikidata", "샤토·생산자·밭 좌표", "CC0", "https://www.wikidata.org/"],
  ["OpenStreetMap", "샤토·생산자·밭 좌표 일부", "ODbL 1.0 · © OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
  ["도멘 공식 사이트, BIVB 등", "뀌베·소유·마을·역사·이름 유래 글 (항목마다 출처 표시)", "각 출처의 사실 정보 인용", ""],
];

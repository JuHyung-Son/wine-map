import { translate } from "./locale";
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

/** B2B page for the UI language: Korean has its own page, every other language uses the English one. */
export const businessHref = (locale: string) => locale === "ko" ? "/ko/business" : "/business";

export const fullTitle = (page?: string) => (page ? `${translate(page)} · ${BRAND.name}` : `${BRAND.name} · ${translate(BRAND.homeTitle)}`);

/** Every data source on the map: [name, what it provides, licence, url]. */
export const SOURCES: [string, string, string, string][] = [
  ["Simone Popov and Ben Baranowski · Galicia V.2", "갈리시아 전문가 노트, DO 네 곳과 서브존의 참고 경계", "게재 허락", "https://b2w.wine"],
  ["Ministerio de Agricultura, Pesca y Alimentación (MAPA)", "Rías Baixas DO 외곽 · 2014년 자료 가공", "CC BY 4.0", "https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos"],
  ["TTB AVA Map Explorer", "나파·윌래밋 AVA 참고 경계", "CC0", "https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer"],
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

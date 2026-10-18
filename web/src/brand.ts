import { translate } from "./locale";
/** Service identity, shared by the map, the pages and the footer. */
export const BRAND = {
  name: "WineGIS",
  tagline: "와인 산지 지도",
  made: "Made in Seoul with ♥",
  description: "부르고뉴 밭(클리마) 등급과 보르도 등급 샤토를 지형·토양·역사와 함께 한국어로 배우는 와인 산지 지도",
  year: 2026,
};

export const fullTitle = (page?: string) => (page ? `${translate(page)} · ${BRAND.name}` : `${BRAND.name} · ${translate(BRAND.tagline)}`);

/** Every data source on the map: [name, what it provides, licence, url]. */
export const SOURCES: [string, string, string, string][] = [
  ["INAO", "AOC 밭 경계(부르고뉴·보르도), 등급", "Licence Ouverte 2.0", "https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/"],
  ["IGN Géoplateforme", "항공사진, Plan IGN 지도, 건물 높이, 하천(BD TOPO), 고도(RGE ALTI)", "Licence Ouverte 2.0", "https://geoservices.ign.fr/"],
  ["Etalab · 지적(PCI)", "리외디 경계와 이름", "Licence Ouverte 2.0", "https://cadastre.data.gouv.fr/"],
  ["BRGM BD Charm-50", "지표 지질(토양 레이어)", "Licence Ouverte 2.0", "https://infoterre.brgm.fr/"],
  ["Base Adresse Nationale", "도멘·샤토 주소 좌표", "Licence Ouverte 2.0", "https://adresse.data.gouv.fr/"],
  ["Wikidata", "샤토 좌표", "CC0", "https://www.wikidata.org/"],
  ["OpenStreetMap", "샤토 좌표 3곳", "ODbL 1.0 · © OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
  ["도멘 공식 사이트, BIVB 등", "뀌베·소유·마을·역사·이름 유래 글 (항목마다 출처 표시)", "각 출처의 사실 정보 인용", ""],
];

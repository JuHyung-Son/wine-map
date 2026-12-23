import type { Locale } from "./locale";
import en from "./locales/en.json";
import { infoPath } from "./pages/regionGuides";
import { REGIONS, type RegionId } from "./regions";

/** Wine-producing country of a mapped region. Fixed labels only; not the visitor's location. */
export const VISIT_COUNTRIES = ["france", "italy", "spain", "portugal", "germany", "austria", "united_states", "chile", "argentina", "south_africa", "australia", "new_zealand"] as const;
export type VisitCountry = (typeof VISIT_COUNTRIES)[number];

const COUNTRY = {
  barolo: "italy",
  barbaresco: "italy",
  "chianti-classico": "italy",
  "barossa": "australia",
  "adelaide-hills": "australia",
  "hunter": "australia",
  "mclaren-vale": "australia",
  "margaret-river": "australia",
  "yarra-valley": "australia",
  "tasmania": "australia",
  "great-southern": "australia",
  etna: "italy",
  ribera: "spain",
  rioja: "spain",
  galicia: "spain",
  priorat: "spain",
  burgundy: "france",
  bordeaux: "france",
  rhone: "france",
  champagne: "france",
  napa: "united_states",
  sonoma: "united_states",
  willamette: "united_states",
  "paso-robles": "united_states",
  "santa-barbara": "united_states",
  "walla-walla": "united_states",
  "finger-lakes": "united_states",
  "us-ava": "united_states",
  mosel: "germany",
  pfalz: "germany",
  rheinhessen: "germany",
  nahe: "germany",
  ahr: "germany",
  rheingau: "germany",
  franken: "germany",
  baden: "germany",
  douro: "portugal",
  "vinho-verde": "portugal",
  dao: "portugal",
  madeira: "portugal",
  portugal: "portugal",
  wachau: "austria",
  kamptal: "austria",
  kremstal: "austria",
  austria: "austria",
  montalcino: "italy",
  bolgheri: "italy",
  "alto-adige": "italy",
  valpolicella: "italy",
  montepulciano: "italy",
  soave: "italy",
  "conegliano-valdobbiadene": "italy",
  franciacorta: "italy",
  maipo: "chile",
  colchagua: "chile",
  "chile-wine": "chile",
  "uco-valley": "argentina",
  mendoza: "argentina",
  "argentina-wine": "argentina",
  "stellenbosch": "south_africa",
  "swartland": "south_africa",
  "walker-bay": "south_africa",
  "south-africa": "south_africa",
  "marlborough": "new_zealand",
  "central-otago": "new_zealand",
  "hawkes-bay": "new_zealand",
  "new-zealand": "new_zealand",
  alsace: "france",
  beaujolais: "france",
  loire: "france",
  jura: "france",
  languedoc: "france",
  roussillon: "france",
  provence: "france",
  "sud-ouest": "france",
  savoie: "france",
  corse: "france",
} as const satisfies Record<RegionId, VisitCountry>;

export function regionCountry(id: RegionId): VisitCountry {
  return COUNTRY[id];
}

/** English catalog name for reports. Omitted when the catalog has no Latin label. */
export function regionEnglishName(sourceName: string): string | undefined {
  const value = (en as Record<string, string>)[sourceName];
  if (!value || /[가-힣@/\\]/.test(value)) return undefined;
  return value;
}

/** Parameters for visit_intent_click. Language is ui_language, added by track(). */
export function visitIntentParams(region: { id: RegionId; name: string }) {
  const region_name = regionEnglishName(region.name);
  return {
    region: region.id,
    ...(region_name ? { region_name } : {}),
    country: regionCountry(region.id),
    page: "map" as const,
  };
}

/** Same-origin contact form, tagged with the region. No email and no external booking URL. */
export function visitContactHref(locale: Locale, regionId: RegionId): string {
  const q = new URLSearchParams({ kind: "visit", region: regionId });
  return `${infoPath(locale, "contact")}?${q}`;
}

export function isRegionId(id: string): id is RegionId {
  return Object.hasOwn(REGIONS, id);
}

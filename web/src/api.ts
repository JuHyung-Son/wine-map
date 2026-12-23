import type { Locale } from "./locale";
import type { BBox } from "./tree";
import type { FranceRegionId, RegionId } from "./regions";
export type Grade = "regional" | "village" | "premier" | "grand";

export interface Entry {
  id: string;
  name: string;
  climat?: string;
  official: string;
  /** Korean reading, for villages, grands crus and regional names */
  ko?: string;
  aliases?: string[];
  app: string;
  grade: Grade;
  village: string;
  region: string;
  communes: string[];
  kind: "app" | "denom" | "aggregate";
  drawn: boolean;
  parent?: string;
  /** boundary reconstructed from cadastre lieux-dits, not drawn by INAO */
  approx?: boolean;
  area_ha: number;
  elev_min: number;
  elev_mean: number;
  elev_max: number;
  slope_mean: number;
  slope_p90: number;
  aspect: number;
  aspect_label: string;
  center: [number, number];
  bbox: [number, number, number, number];
}

export interface Index {
  source: string;
  built: string;
  regions: Record<string, string>;
  entries: Entry[];
}

export interface Brief {
  id: string;
  name: string;
  grade: Grade;
}

export interface LieuDitBrief {
  id: string;
  name: string;
  grade: Grade;
  main: string;
  share?: number;
  bbox: [number, number, number, number];
}

export interface GeolBrief {
  ko: string;
  lith: string;
  descr: string;
  color: string;
  share: number;
}

export interface ClimatDetail extends Entry {
  parent_name?: string;
  children?: Brief[];
  geology?: GeolBrief[];
  lieuxdits?: LieuDitBrief[];
  owners?: Owners;
  wines?: WineRef[];
  etymology?: Story;
}

export interface Source {
  url: string;
  /** official | domaine | secondary */
  type: string;
  accessed: string;
}

export interface Owners {
  climat_id: string;
  monopole: boolean | null;
  owner: string | null;
  owners_count: number | null;
  owners_note: string;
  sources: Source[];
}

/** A place a wine or producer is tied to, by reference "kind:id". */
export type PlaceKind = "origin-unit" | "origin" | "priorat" | "vineyard" | "commune" | "champagne-lieu" | "ava" | "climat" | "lieudit" | "bx" | "rh" | "fr" | "chateau";

export interface Place {
  designation?: "DOCG" | "DOC" | "IGT";
  ref: string;
  kind: PlaceKind;
  id: string;
  name: string;
  grade?: string;
  region: string;
  bbox?: [number, number, number, number];
  point?: [number, number];
}

export type WineColour = "rouge" | "blanc" | "rose" | "unknown";
export type WineRole = "grand_vin" | "second" | "third";

/** A wine in a list. */
export interface WineRef {
  record_kind?: "brand";
  source_type?: "official" | "secondary";
  id: string;
  name: string;
  colour: WineColour;
  role?: WineRole;
  style?: string;
  producer: string;
  producer_name: string;
  /** grade of its appellation place */
  grade?: string;
  /** how it is tied to the place listing it */
  via?: "geography" | "appellation" | "vineyard" | "estate";
}

/** A wine with its places resolved. */
export interface WineView {
  classification?: { label: string; vintages: string; source_url: string };
  geographical_units?: string[];
  wine_terms?: string[];
  record_kind?: "brand";
  source_type?: "official" | "secondary";
  id: string;
  name: string;
  ko?: string;
  role?: WineRole;
  colour: WineColour;
  style?: string;
  grapes?: string[];
  appellation?: Place;
  vineyards?: Place[];
  monopole?: boolean;
  source_url?: string;
  note?: string;
  producer: string;
  producer_name: string;
}

export interface PlaceWines {
  place: Place;
  wines: WineRef[];
  producers?: ProducerBrief[];
}

export interface WineDetail {
  wine: WineView;
  producer: ProducerBrief;
  siblings: WineRef[];
  same_place: PlaceWines[];
}

export interface Story {
  climat_id: string;
  text_ko: string;
  sources: Source[];
}

export interface LookAt {
  longitude: number;
  latitude: number;
  range: number;
  tilt: number;
  heading: number;
}

interface RegionalStop {
  title: Record<Locale, string>;
  text: Record<Locale, string>;
  look_at: LookAt;
  credit: string;
  sources: Source[];
}

export type TourStop = RegionalStop | ClimatStop;

interface ClimatStop extends Story {
  name: string;
  center: [number, number];
  bbox: [number, number, number, number];
}

export interface HistoryEvent {
  year: number;
  year_label: string;
  title_ko: string;
  text_ko: string;
  climat_ids: string[];
  sources: Source[];
}

export type ProducerKind = "domaine" | "chateau" | "maison" | "winery";
export type ProducerRegistration = "RM" | "NM";

export interface ProducerBrief {
  id: string;
  name: string;
  region: string;
  kind: ProducerKind;
  village: string;
  wines: number;
  lonlat: [number, number] | null;
  coord_src?: string;
  coord_evidence?: string;
  registration?: ProducerRegistration;
  /** the place the producer is (a Bordeaux classified château) */
  estate?: Place;
}

export interface Producer {
  expert_pick?: {title: string; credit: string; url: string};
  location_area?: string;
  vineyards?: Place[];
  profile?: { text_ko: string; sources: Source[] };
  source_type?: "official" | "secondary";
  id: string;
  name: string;
  ko?: string;
  region: string;
  kind: ProducerKind;
  village: string;
  site: string;
  sources: string[];
  address?: string;
  lonlat: [number, number] | null;
  coord_src?: string;
  coord_evidence?: string;
  registration?: ProducerRegistration;
  registration_source?: string;
  estate?: Place;
  wines: WineView[];
  /** Burgundy: village AOC(s) of the cellar commune; by_commune when linked only through its classified places */
  village_places?: Place[];
  village_by_commune?: boolean;
  /** producers with wines in the same cellar commune */
  peers?: ProducerBrief[];
  /** appellations the producer lists in an official directory; not cuvées */
  produced?: ProducedList;
}

export interface ProducedList {
  source_url: string;
  accessed: string;
  items: { label: string; colour: WineColour; place?: Place }[];
}

export interface VillageCard {
  id: string;
  name: string;
  style?: Story;
  grands: Brief[];
  premiers: number;
  lieux: number;
  domaines: ProducerBrief[];
  elev_min: number;
  elev_max: number;
  bbox: [number, number, number, number];
}

export interface LieuDit {
  id: string;
  name: string;
  commune: string;
  village: string;
  grade: Grade;
  main: string;
  climat?: string;
  bbox: [number, number, number, number];
  center: [number, number];
}

export interface LieuDitDetail extends LieuDit {
  cadastre: string;
  vineyard: number;
  overlaps: { id: string; share: number }[];
  geol?: GeolBrief[];
  area_ha: number;
  elev_min: number;
  elev_mean: number;
  elev_max: number;
  slope_mean: number;
  aspect: number;
  aspect_label: string;
  main_name: string;
  climat_name?: string;
}

export interface Bordeaux {
  source: string;
  regions: Record<string, string>;
  entries: (BxEntry & { official: string; communes: string[]; area_ha?: number; source_url?: string; drawn: boolean; parent?: string })[];
  chateaux: (Chateau & { tier: string | number; coord_src?: string; wikidata?: string })[];
}

export interface FranceEntry {
  id: string;
  region: FranceRegionId;
  name: string;
  kind: "appellation" | "geographical-denomination";
  source_url: string;
  note?: Record<Locale, string>;
  bbox?: BBox;
}

export interface FranceIndex {
  source: string;
  source_file: string;
  regions: { id: FranceRegionId; entries: FranceEntry[] }[];
}

export interface Geology {
  source: string;
  liths: { key: string; ko: string }[];
  legend: { ko: string; descr: string; lith: string; color: string; notation: string }[];
}

export interface BxEntry {
  id: string;
  name: string;
  ko: string;
  tier: number;
  region: string;
  bbox?: [number, number, number, number];
  center?: [number, number];
}

export interface Chateau {
  id: string;
  name: string;
  class: string;
  rank: string;
  lonlat: [number, number] | null;
  aoc?: string;
}

export interface SearchResult {
  vineyards?: string[];
  category?: string;
  id: string;
  name: string;
  ko?: string;
  grade: Grade;
  village: string;
  region: string;
  score: number;
  /** absent for Burgundy climats */
  type?: "origin" | "origin-unit" | "priorat" | "vineyard" | "lieudit" | "bx" | "ava" | "rh" | "fr" | "chateau" | "producer" | "wine";
  note?: string;
  bbox?: [number, number, number, number];
}

export type LabelRole = "village" | "grade" | "climat" | "appellation" | "lieudit" | "chateau" | "producer" | "wine" | "term" | "year" | "unknown";

export interface LabelResult {
  input: string;
  match?: SearchResult;
  parts: { text: string; role: LabelRole; note?: string }[];
  notes: string[];
  candidates: SearchResult[];
  lieudit?: LieuDit;
  lieuxdits?: LieuDitBrief[];
  chateau?: Chateau;
  bordeaux?: BxEntry;
  producer?: { id: string; name: string; kind: ProducerKind; wines: number; wine?: WineRef };
  /** the wine the label reads as */
  wine?: WineRef;
}

export interface Profile {
  length: number;
  points: { d: number; elev: number; lon: number; lat: number }[];
  segments: { from: number; to: number; id?: string; name?: string; grade?: Grade; kind?: "rh"; category?: string }[];
}

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  vineyard: (id: string, signal?: AbortSignal) => getJSON<{id:string;name:string;region:string;bbox?:BBox}>(`/api/us-vineyard/${encodeURIComponent(id)}`, signal),
  index: () => getJSON<Index>("/api/climats"),
  climat: (id: string, signal?: AbortSignal) =>
    getJSON<ClimatDetail>(`/api/climat/${encodeURIComponent(id)}`, signal),
  search: (q: string, signal?: AbortSignal) =>
    getJSON<{ q: string; results: SearchResult[] }>(
      `/api/search?q=${encodeURIComponent(q)}&limit=12`,
      signal,
    ),
  profile: (from: [number, number], to: [number, number], signal?: AbortSignal) =>
    getJSON<Profile>(`/api/profile?from=${from[0].toFixed(6)},${from[1].toFixed(6)}&to=${to[0].toFixed(6)},${to[1].toFixed(6)}`, signal),
  label: (q: string, signal?: AbortSignal) => getJSON<LabelResult>(`/api/label?q=${encodeURIComponent(q)}`, signal),
  lieudit: (id: string, signal?: AbortSignal) => getJSON<LieuDitDetail>(`/api/lieudit/${encodeURIComponent(id)}`, signal),
  priorat: () => getJSON<import("./priorat").PrioratIndex>("/api/priorat"),
  avas: () => getJSON<AVAIndex>("/api/avas"),
  rhone: () => getJSON<RhoneIndex>("/api/rhone"),
 rhoneDetail: (id: string) => getJSON<{entry: RhoneEntry; geol: GeolBrief[]}>(`/api/rhone/${encodeURIComponent(id)}`),
  bordeaux: () => getJSON<Bordeaux>("/api/bordeaux"),
  france: () => getJSON<FranceIndex>("/api/france"),
  geology: () => getJSON<Geology>("/api/geology"),
  producers: () => getJSON<ProducerBrief[]>("/api/producers"),
  producer: (id: string, signal?: AbortSignal) => getJSON<Producer>(`/api/producer/${encodeURIComponent(id)}`, signal),
  wine: (id: string, signal?: AbortSignal) => getJSON<WineDetail>(`/api/wine/${encodeURIComponent(id)}`, signal),
  /** the wines of a place, by reference "kind:id" */
  wines: (place: string, signal?: AbortSignal) => getJSON<PlaceWines>(`/api/wines?place=${encodeURIComponent(place)}`, signal),
  village: (id: string, signal?: AbortSignal) => getJSON<VillageCard>(`/api/village/${encodeURIComponent(id)}`, signal),
  tour: (region?: string) => getJSON<TourStop[]>(region ? `/api/tour?region=${encodeURIComponent(region)}` : "/api/tour"),
  history: () => getJSON<HistoryEvent[]>("/api/history"),
  /** contact form; rejects with the server's Korean message */
  contact: async (body: { kind: string; message: string; reply: string; page: string; website: string; region?: string }) => {
    const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return;
    const msg = await res
      .json()
      .then((j: { error?: string }) => j.error)
      .catch(() => undefined);
    throw new Error(msg ?? "보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
  },
};

export interface RhoneEntry {
 id: string; name: string; ko: string; official: string; category: string;
 source_url: string; accessed: string; parent?: string; communes: string[];
 bbox?: [number,number,number,number]; center?: [number,number]; area_ha?: number; vineyard?: number;
 terrain?: {elev_min:number; elev_mean:number; elev_max:number; slope_mean:number; aspect:number; aspect_label:string; samples:number};
}
export interface RhoneIndex { outlines?: import("geojson").FeatureCollection; source: string; built: string; entries: RhoneEntry[]; lieuxdits?: RhoneEntry[] }

export interface AVA { broad: boolean; terrain?: {elev_min:number; elev_max:number; elev_mean:number; samples:number}; id: string; name: string; region: RegionId; source: "ttb" | "uc-davis"; regions?: string[]; cfr: string; source_url: string; within: string[]; overlaps: string[]; area_ha: number; bbox: [number,number,number,number] }
export interface AVAIndex {
 vineyard_regions?: string[]; terrain_regions?: Record<string,{bounds:[number,number,number,number];tiles:number}>; terrain_sources?: {title:string;publicationDate:string;downloadURL:string;vendorMetaUrl:string}[]; entries: AVA[]; accessed: string; national_accessed?: string }

import catalog from '../../content/origins.json';

/** Legal origin, geographical unit and a wine's terms are independent identities. */
export interface OriginSource {
  name: string;
  url: string;
  type: 'official' | 'secondary';
  accessed: string;
}
export interface OriginBoundary {
  note?: string;
  bbox?: [number, number, number, number];
  url: string;
  meaning: 'appellation' | 'geographical_unit' | 'municipal_production_context';
  source: OriginSource;
  license: string;
  approx: boolean;
}
export interface ExpertNote {
  summary_ko: string;
  summary_en: string;
  summary_ja: string;
  sources: OriginSource[];
}
/** Where a name is written when its boundary cannot be shown; not a centre or an extent. */
export interface OriginPlace { center: [number, number]; source: OriginSource }
export interface OriginDefinition {
  /** No open licence covers the official boundaries, so neither the origin nor its units carry one. */
  names_only?: boolean;
  /** Wider origins that contain this one, widest first. */
  within?: string[];
  place?: OriginPlace;
  expert_note?: ExpertNote;
  id: string;
  country: string;
  region_id: string;
  name: string;
  designation: 'DOCG' | 'DOC' | 'IGT' | 'DO' | 'GI' | 'g.U.' | 'DAC' | 'DOP' | 'IGP' | 'IG' | 'WO';
  geography: {term: string; description: string};
  wine: {terms: string[]; description: string};
  units_status: 'not_collected' | 'partial' | 'complete' | 'none_registered';
  boundary: OriginBoundary | null;
  sources: OriginSource[];
}
export interface GeographicalUnit {
  place?: OriginPlace;
  expert_note?: ExpertNote;
  context_boundary?: OriginBoundary;
  legal_definition?: {text:string;source:OriginSource};
  id: string;
  origin_id: string;
  name: string;
  kind: 'MGA' | 'UGA' | 'Contrada' | 'Sottozona' | 'Vigna' | 'Subzona' | 'Region' | 'Subregion' | 'Einzellage' | 'Ried' | 'Sub-região' | 'Área' | 'Ward';
  municipality?: string;
  boundary: OriginBoundary | null;
  sources: OriginSource[];
}
export interface OriginCatalog {
  version: 1;
  origins: OriginDefinition[];
  units: GeographicalUnit[];
}
// The same content file is validated by the server loader and catalog tests.
export const ORIGIN_CATALOG = catalog as OriginCatalog;
/** Units by id: the bundled ones, plus each lazy file once it has loaded. */
const UNITS = new Map(ORIGIN_CATALOG.units.map(u => [u.id, u]));
export const originUnit = (id: string) => UNITS.get(id);

/** One content/origin-units file; the server reads the same files for search. */
export interface LazyUnits {
  kind: string;
  boundary: Omit<OriginBoundary, 'bbox'>;
  units: {id: string; origin_id: string; name: string; municipality?: string; bbox: number[]}[];
}
export const expandUnits = ({kind, boundary, units}: LazyUnits) => units.map(({bbox, ...u}) =>
  ({...u, kind, boundary: {...boundary, bbox}, sources: [boundary.source]}) as GeographicalUnit);

// Too many for the first download, so each state is its own chunk. First match wins.
const LAZY_UNITS: [RegExp, () => Promise<{default: unknown}>][] = [
  [/^at-ried-b\d/, () => import('../../content/origin-units/burgenland.json')],
  [/^at-ried-\d/, () => import('../../content/origin-units/niederoesterreich.json')],
];

const lazyFile = (id: string) => LAZY_UNITS.find(([ids]) => ids.test(id))?.[1];
/** Listed in a file that the bundle leaves out, so only loadOriginUnit can tell whether it exists. */
export const isLazyUnit = (id: string) => !UNITS.has(id) && !!lazyFile(id);

/** A unit by id, fetching the file that lists it on first use. */
export async function loadOriginUnit(id: string): Promise<GeographicalUnit | undefined> {
  const load = !UNITS.has(id) && lazyFile(id);
  if (load) for (const u of expandUnits((await load()).default as LazyUnits)) UNITS.set(u.id, u);
  return UNITS.get(id);
}

export const ORIGINS = Object.fromEntries(ORIGIN_CATALOG.origins.map(o => [o.id,o]));

export const WARD_DESCRIPTION = "Wine of Origin 제도에서 가장 작은 생산 구역인 와드(Ward)입니다.";
export const NAMES_ONLY_NOTE = "공식 경계는 공개 라이선스가 확인되지 않아 지도에 그리지 않습니다. 지도에 있는 이름은 같은 이름의 지명이나 그 근처의 대표 지명에 놓은 것이며, 산지의 중심이나 범위를 뜻하지 않습니다. 놓을 지명을 확인하지 못한 이름은 지도에 없습니다.";
/** The view of a written name, about 10 km each way, as in internal/server/origins.go. */
const placeFrame = (place?: OriginPlace): [number, number, number, number] | null =>
  place ? [place.center[0] - 0.1, place.center[1] - 0.1, place.center[0] + 0.1, place.center[1] + 0.1] : null;
export const originFrame = (o: OriginDefinition) => o.boundary?.bbox ?? placeFrame(o.place);
/** A ward without a place of its own shows its district's. A province or region says too little. */
const districtPlace = (u: GeographicalUnit) => ORIGINS[u.origin_id]?.geography.term === "District" ? ORIGINS[u.origin_id].place : undefined;
export const unitFrame = (u: GeographicalUnit) =>
  u.boundary?.bbox ?? u.context_boundary?.bbox ?? placeFrame(u.place ?? districtPlace(u));
/** The EU quality scheme behind a designation, or null outside the EU (Chile's DO is a national term). */
export const euOriginScheme = ({country, designation}: Pick<OriginDefinition, 'country' | 'designation'>) => ['AU', 'CL', 'AR', 'NZ', 'ZA'].includes(country) ? null : designation === 'IGT' || designation === 'IGP' ? 'IGP / PGI' : 'DOP / PDO';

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
export interface OriginDefinition {
  expert_note?: ExpertNote;
  id: string;
  country: string;
  region_id: string;
  name: string;
  designation: 'DOCG' | 'DOC' | 'IGT' | 'DO' | 'GI' | 'g.U.' | 'DAC' | 'DOP' | 'IGP' | 'IG';
  geography: {term: string; description: string};
  wine: {terms: string[]; description: string};
  units_status: 'not_collected' | 'partial' | 'complete' | 'none_registered';
  boundary: OriginBoundary | null;
  sources: OriginSource[];
}
export interface GeographicalUnit {
  expert_note?: ExpertNote;
  context_boundary?: OriginBoundary;
  legal_definition?: {text:string;source:OriginSource};
  id: string;
  origin_id: string;
  name: string;
  kind: 'MGA' | 'UGA' | 'Contrada' | 'Sottozona' | 'Vigna' | 'Subzona' | 'Region' | 'Subregion' | 'Einzellage' | 'Ried' | 'Sub-região' | 'Área';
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
/** The EU quality scheme behind a designation, or null outside the EU (Chile's DO is a national term). */
export const euOriginScheme = ({country, designation}: Pick<OriginDefinition, 'country' | 'designation'>) => ['AU', 'CL', 'AR'].includes(country) ? null : designation === 'IGT' || designation === 'IGP' ? 'IGP / PGI' : 'DOP / PDO';

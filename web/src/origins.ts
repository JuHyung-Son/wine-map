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
  designation: 'DOCG' | 'DOC' | 'IGT' | 'DO' | 'GI';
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
  kind: 'MGA' | 'UGA' | 'Contrada' | 'Sottozona' | 'Subzona' | 'Region' | 'Subregion';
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
export const ORIGINS = Object.fromEntries(ORIGIN_CATALOG.origins.map(o => [o.id,o]));
export const euOriginScheme = (designation: OriginDefinition['designation']) => designation === 'GI' ? null : designation === 'IGT' ? 'IGP / PGI' : 'DOP / PDO';

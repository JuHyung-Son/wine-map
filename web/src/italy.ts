import { ORIGIN_CATALOG } from './origins';
export type { OriginDefinition as OriginExample } from './origins';
export const ITALY_CLASSIFICATION_SOURCE = "https://www.masaf.gov.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/395";
export const ITALY_ORIGIN_EXAMPLES = ORIGIN_CATALOG.origins.filter(o => o.country === 'IT' && ['barolo', 'barbaresco', 'chianti-classico', 'etna'].includes(o.region_id));

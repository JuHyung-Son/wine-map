import type {FilterSpecification, Map as MLMap} from 'maplibre-gl';

export const metricScale = {unit: "metric", maxWidth: 90} as const;
const LOW_DENSITY_PRODUCER_LIMIT = 100;
const OVERVIEW_MIN_ZOOM = 6;
export const detailDotFilter = [
 'any', ['==', ['get', 'low_density'], true], ['>=', ['zoom'], ['coalesce', ['get', 'min_display_zoom'], 0]],
] satisfies FilterSpecification;

export function lowDensityRegions(producers: readonly {region: string}[]): Set<string> {
 const counts = new Map<string, number>();
 for (const {region} of producers) counts.set(region, (counts.get(region) ?? 0) + 1);
 const regions = new Set<string>();
 for (const [region, count] of counts) if (count < LOW_DENSITY_PRODUCER_LIMIT) regions.add(region);
 return regions;
}

const producerLayers=['domaine-dot','domaine-label','domaine-registration','chateau-dot','chateau-label'];
/** Same centre-of-screen 90 px measurement as the metric scale control. */
export function scaleDistance(map:MLMap):number {
 const {clientWidth:w,clientHeight:h}=map.getContainer();
 const left=map.unproject([w/2-metricScale.maxWidth/2,h/2]),right=map.unproject([w/2+metricScale.maxWidth/2,h/2]);
 return left.distanceTo(right);
}
export function producerScaleVisible(map:MLMap):boolean {
 return scaleDistance(map)<2000;
}
export function applyProducerVisibility(map:MLMap,enabled:boolean,overviewRegion:string|undefined) {
 const ids=producerLayers.filter(id=>map.getLayer(id));
 if(!ids.length)return;
 const detail = enabled && producerScaleVisible(map);
 const filter: FilterSpecification | undefined = detail ? detailDotFilter
  : enabled && overviewRegion && map.getZoom() >= OVERVIEW_MIN_ZOOM
   ? ['==', ['get', 'region'], overviewRegion] : undefined;
 if (filter && ids.includes('domaine-dot')) {
  // A region switch changes the operand even when the operator stays the same.
  const current = map.getFilter('domaine-dot');
  if (!Array.isArray(current) || current[0] !== filter[0] || (!detail && current[2] !== overviewRegion)) {
   map.setFilter('domaine-dot', filter);
  }
 }
 for (const id of ids) {
  const visible = id === 'domaine-dot' ? !!filter : detail;
  const visibility = visible ? 'visible' : 'none';
  if (map.getLayoutProperty(id, 'visibility') !== visibility) map.setLayoutProperty(id, 'visibility', visibility);
 }
}
export function bindProducerScale(map:MLMap,enabled:boolean,overviewRegion:string|undefined) {
 const apply=()=>applyProducerVisibility(map,enabled,overviewRegion);
 map.on('move',apply);map.on('style.load',apply);apply();
 return ()=>{map.off('move',apply);map.off('style.load',apply);};
}

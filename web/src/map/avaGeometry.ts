import polygonClipping from 'polygon-clipping';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import { REGION_LIST } from '../regions';

/**
 * A parent AVA contains another AVA in this dataset.
 * The server sets `broad` from the published Within names (a child lists its
 * parents). Partial overlaps are a separate relation and are not containment.
 */
export function isParentAVA(feature: { properties?: { broad?: unknown } | null }): boolean {
 const broad = feature.properties?.broad;
 return broad === true || broad === 'true';
}

const FILLED_PARENTS = new Set(REGION_LIST.flatMap(r => r.fillParentAVA && r.parentAVA ? [r.parentAVA] : []));

/**
 * Display fill only. Original polygons stay in the source for outlines and hits.
 * Leaves (AVAs that contain no other AVA here) are dissolved once per region so
 * same-colour overlaps do not stack. Containing parents are left out of the wash,
 * except a region's own AVA when its leaves cover only a small part (fillParentAVA).
 */
export function dissolveAVARegions(source: FeatureCollection<Polygon | MultiPolygon>): FeatureCollection<MultiPolygon> {
 const groups = new Map<string, polygonClipping.MultiPolygon[]>();
 for (const f of source.features) {
  if (isParentAVA(f) && !FILLED_PARENTS.has(f.properties?.id)) continue;
  const region = String(f.properties?.region);
  const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const group = groups.get(region) ?? [];
  group.push(polygons as polygonClipping.MultiPolygon);
  groups.set(region, group);
 }
 return {type:'FeatureCollection', features:[...groups].map(([region,polygons])=>({
  type:'Feature', properties:{region},
  geometry:{type:'MultiPolygon',coordinates:polygonClipping.union(polygons[0],...polygons.slice(1))},
 }))};
}

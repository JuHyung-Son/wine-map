import polygonClipping from 'polygon-clipping';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';

/** Display-only coverage; original AVAs remain untouched for outlines and selection. */
export function dissolveAVARegions(source: FeatureCollection<Polygon | MultiPolygon>): FeatureCollection<MultiPolygon> {
 const groups = new Map<string, polygonClipping.MultiPolygon[]>();
 for (const f of source.features) {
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

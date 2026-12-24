import type { LayerSpecification, Map as MLMap, VectorSourceSpecification } from "maplibre-gl";
import { retrySameOriginSources } from "./retry";
import { applyTilesOriginToStyle } from "./tileOrigin";

/** Replaces a live GeoJSON source by vector tiles. Its layers keep their order, filters, paint, zooms and visibility. */
export function showVectorTiles(map: MLMap, id: string, tiles: VectorSourceSpecification, sourceLayer: (layer: LayerSpecification) => string) {
  const style = map.getStyle(), order = map.getLayersOrder();
  const own = new Map(style.layers.filter(l => "source" in l && l.source === id).map(l => [l.id, l]));
  for (const layer of own.keys()) map.removeLayer(layer);
  map.removeSource(id);
  const source = { ...tiles, attribution: (style.sources[id] as { attribution?: string }).attribution };
  // Same tile host and retries as the composed style, which this source does not pass through.
  map.addSource(id, applyTilesOriginToStyle({ version: 8, layers: [], sources: retrySameOriginSources({ [id]: source }) }).sources[id]);
  // Last first, so the layer above is always back in place.
  for (let i = order.length - 1; i >= 0; i--) {
    const layer = own.get(order[i]);
    if (layer) map.addLayer({ ...layer, "source-layer": sourceLayer(layer) } as LayerSpecification, order[i + 1]);
  }
}

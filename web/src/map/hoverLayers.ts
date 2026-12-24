import type { Map as MLMap } from "maplibre-gl";
import type { MapHit } from "./pickHit";
import { idsFilter } from "./style";

/** Hover layers that light up for a hit, with the id to show. Climats use feature-state instead (MapView setHover). */
export function hoverTargets(hit: MapHit | null): Record<string, string> {
  if (hit?.kind === "ava") return { "ava-hover": hit.id };
  if (hit?.kind === "fr") return { "france-hover-fill": hit.id, "france-hover-line": hit.id };
  if (hit?.kind === "origin-unit" && hit.layer) return { [hit.layer.replace(/(fill|label)$/, "hover")]: hit.id };
  return {};
}

/**
 * Remembers the lit hover layers and touches only those that change. Every setFilter call costs a frame, even with
 * an equal filter, and a different one reloads the layer's source and redraws all 3D terrain textures.
 */
export function bindHoverLayers(map: Pick<MLMap, "getLayer" | "setFilter">) {
  let lit: Record<string, string> = {};
  return (hit: MapHit | null) => {
    const next = hoverTargets(hit);
    for (const layer of new Set([...Object.keys(lit), ...Object.keys(next)])) {
      if (lit[layer] !== next[layer] && map.getLayer(layer)) map.setFilter(layer, idsFilter(next[layer] ? [next[layer]] : []));
    }
    lit = next;
  };
}

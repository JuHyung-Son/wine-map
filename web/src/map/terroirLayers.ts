import { PALETTE as P, TYPE } from "./cartography";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import type { RegionConfig } from "../regions";

const RIVER = P.slate;
const VIEW = P.ochre;

export function terroirLayers(regions: RegionConfig[], enabled: boolean) {
  const sources: Record<string, SourceSpecification> = {};
  const layers: LayerSpecification[] = [];
  if (!enabled) return { sources, layers };
  for (const { id, terroir } of regions) {
    if (!terroir) continue;
    const source = id + "-terroir";
    sources[source] = {
      type: "geojson", data: terroir.url,
      attribution: `<a href="${terroir.source_url}">${terroir.source}</a>`,
    };
    const labels = {
      "text-field": ["get", "name"] as ["get", string],
      "text-font": [TYPE.italic], "text-size": 13,
    };
    const halo = { "text-halo-color": P.charcoal, "text-halo-width": 1.6 };
    layers.push(
      { id: source + "-river", type: "line", source, minzoom: 6,
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": RIVER, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.8, 12, 4] } },
      { id: source + "-river-hit", type: "line", source, minzoom: 6,
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-width": 14, "line-opacity": 0 } },
      { id: source + "-river-label", type: "symbol", source, minzoom: 8,
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { ...labels, "symbol-placement": "line", "symbol-spacing": 320 },
        paint: { ...halo, "text-color": P.limestone } },
      { id: source + "-view", type: "circle", source, minzoom: 6,
        filter: ["==", ["geometry-type"], "Point"],
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 4, 12, 7],
          "circle-color": VIEW, "circle-stroke-color": P.charcoal, "circle-stroke-width": 1.6 } },
      { id: source + "-view-label", type: "symbol", source, minzoom: 9,
        filter: ["==", ["geometry-type"], "Point"],
        layout: { ...labels, "text-offset": [0, -0.85], "text-anchor": "bottom" },
        paint: { ...halo, "text-color": P.chalk } },
    );
  }
  return { sources, layers };
}

export const terroirLegend: [string, string][] = [[RIVER, "강"], [VIEW, "전망 지점"]];

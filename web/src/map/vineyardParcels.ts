import type { LayerSpecification, VectorSourceSpecification } from "maplibre-gl";
import type { BBox } from "../tree";
import { VINEYARD_ZOOM } from "./cartography";
import type { Basemap } from "./style";

/**
 * Vineyard parcels of public registers and land-use maps (scripts/build_vineyard_parcels.py).
 * They show where vines grow. They are not appellation, cru or ownership boundaries, so they have
 * no names and no click target, and they stay off until the user turns them on. `bounds` keeps the map from requesting tiles outside the data.
 */
const PARCEL_SETS: { id: string; bounds: BBox; attribution: string }[] = [
  { id: "tuscany-vineyard-parcels", bounds: [9.81, 42.32, 12.3, 44.42],
    attribution: '<a href="https://dati.toscana.it/dataset/vigneti-regione-toscana">Regione Toscana · ARTEA · Vigneti 2025</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY</a>' },
  { id: "portugal-vineyard-parcels", bounds: [-31.3, 32.3, -6.1, 42.2],
    attribution: '<a href="https://www.ifap.pt/isip/ows/">IFAP · iSIP 2026</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>' },
  { id: "california-vineyard-parcels", bounds: [-124.5, 32.5, -114.1, 42.1],
    attribution: '<a href="https://data.cnra.ca.gov/dataset/statewide-crop-mapping">California DWR · Statewide Crop Mapping 2023 · Land IQ</a>' },
];

export const PARCEL_SOURCE_IDS = PARCEL_SETS.map(set => set.id);
export const PARCEL_LAYER_IDS = PARCEL_SOURCE_IDS.flatMap(id => [`${id}-fill`, `${id}-line`]);
/** Leaf greens outside PALETTE: every palette green already means an appellation or a soil. */
export const parcelColor = (base: Basemap) => base === "satellite" ? "#c4e08a" : "#4a6b1e";

export const parcelSources = (origin: string): Record<string, VectorSourceSpecification> =>
  Object.fromEntries(PARCEL_SETS.map(({ id, bounds, attribution }) => [id, {
    type: "vector", tiles: [`${origin}/tiles/${id}/{z}/{x}/{y}.mvt`], minzoom: VINEYARD_ZOOM, maxzoom: 14, bounds, attribution,
  }]));

export function parcelLayers(shown: boolean, base: Basemap): LayerSpecification[] {
  const color = parcelColor(base);
  const layout = { visibility: shown ? "visible" as const : "none" as const };
  return PARCEL_SOURCE_IDS.flatMap((id): LayerSpecification[] => {
    const source = { source: id, "source-layer": "parcels", minzoom: VINEYARD_ZOOM, layout };
    return [
      { id: `${id}-fill`, type: "fill", ...source, paint: { "fill-color": color, "fill-opacity": base === "satellite" ? 0.16 : 0.22 } },
      { id: `${id}-line`, type: "line", ...source, paint: { "line-color": color, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.4, 14, 0.8, 17, 1.6], "line-opacity": 0.9 } },
    ];
  });
}

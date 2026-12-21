import { overviewOpacity, OUTLINE_ZOOM, PALETTE as P, TYPE, CARTOGRAPHY as C, REGION_DETAIL_ZOOM } from "./cartography";
import type { ExpressionSpecification, LayerSpecification, SourceSpecification } from "maplibre-gl";
import { REGION_LIST } from "../regions";
import { translate } from "../locale";
import type { Basemap } from "./style";

export const FRANCE_BOUNDS: [number, number, number, number] = [-2.1, 41.4, 9.6, 49.1];
export const FRANCE_OVERVIEW_END = REGION_DETAIL_ZOOM;
// cmd/pipeline/france.go omits the separate line layer before z12 to keep tiles small.
export const FRANCE_OUTLINE_ZOOM = 12;
export const FRANCE_GRAND_CRU_COLOR = P.gold;

export function franceOverview(): SourceSpecification {
  return {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: REGION_LIST.flatMap(r => r.france ? (r.overviewLabels ?? []).map(label => ({
        type: "Feature" as const,
        properties: { region: r.id, name: translate(label.name) },
        geometry: { type: "Point" as const, coordinates: label.center },
      })) : []),
    },
  };
}

export const FRANCE_CRU_LABEL_ZOOM = 8;

export function franceCruOverview(): SourceSpecification {
  return {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: REGION_LIST.flatMap(r => r.france?.crus ? r.france.crus.items.map(cru => ({
        type: "Feature" as const,
        properties: { region: r.id, id: cru.id, name: cru.name, color: r.france!.crus!.color },
        geometry: { type: "Point" as const, coordinates: [...cru.center] },
      })) : []),
    },
  };
}

export function franceStyle(available: boolean, shown: boolean, picked: string[], base: Basemap): {sources: Record<string, SourceSpecification>; layers: LayerSpecification[]} {
  if (!available) return { sources: {}, layers: [] };
  const colors = REGION_LIST.flatMap(r => r.france ? [r.id, r.france.color] : []);
  const regional = colors.length ? ["match", ["get", "region"], ...colors, P.straw] as unknown as ExpressionSpecification : P.straw;
  const detailColors = REGION_LIST.flatMap(r => r.france?.detailColor ? [r.id, r.france.detailColor] : []);
  const detailed = detailColors.length ? ["match", ["get", "region"], ...detailColors, regional] as unknown as ExpressionSpecification : regional;
  const grandCru: ExpressionSpecification = ["boolean", ["get", "grand_cru"], false];
  const crus = REGION_LIST.flatMap(r => r.france?.crus ? [r.france.crus] : []);
  // Cru AOCs keep their colour from the overview on, so the region view already shows where they are.
  const withCrus = (base: ExpressionSpecification | string): ExpressionSpecification | string => crus.length
    ? ["case", ...crus.flatMap(c => [["in", ["get", "id"], ["literal", c.items.map(i => i.id)]], c.color]), base] as unknown as ExpressionSpecification
    : base;
  const overview = withCrus(regional);
  const local: ExpressionSpecification = ["case", grandCru, FRANCE_GRAND_CRU_COLOR, withCrus(detailed)];
  const layout = { visibility: shown ? "visible" as const : "none" as const };
  const sat = base === "satellite";
  // Paint broad production zones first and smaller, verified subdivisions on top.
  const bySize: ExpressionSpecification = ["-", ["coalesce", ["get", "area"], 0]];
  const filter: ExpressionSpecification = ["in", ["get", "id"], ["literal", picked]];
  return {
    sources: {
      france: {
        type: "vector", tiles: ["/tiles/france/{z}/{x}/{y}.mvt"], minzoom: 6, maxzoom: 14, bounds: FRANCE_BOUNDS,
        attribution: '<a href="https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao">INAO · Licence Ouverte · reference boundaries</a>',
      },
      "france-overview": franceOverview(),
      "france-cru-overview": franceCruOverview(),
    },
    layers: [
      { id: "france-fill", type: "fill", source: "france", "source-layer": "areas", minzoom: 6, layout: { ...layout, "fill-sort-key": bySize }, paint: {
        "fill-color": ["step", ["zoom"], overview, FRANCE_OVERVIEW_END, local],
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, overviewOpacity(sat), 10, sat ? 0.31 : 0.43, 15, 0.08],
      } },
      { id: "france-outline", type: "line", source: "france", "source-layer": "areas", minzoom: OUTLINE_ZOOM, maxzoom: FRANCE_OUTLINE_ZOOM, layout,
        paint: { "line-color": local, "line-width": 1.1, "line-opacity": 0.9 } },
      { id: "france-detail-outline", type: "line", source: "france", "source-layer": "outlines", minzoom: FRANCE_OUTLINE_ZOOM, layout, paint: { "line-color": local, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.1, 16, 1.6], "line-opacity": 0.9 } },
      { id: "france-hover-fill", type: "fill", source: "france", "source-layer": "areas", filter: ["==", ["get", "id"], ""], minzoom: FRANCE_OVERVIEW_END, maxzoom: FRANCE_OUTLINE_ZOOM, layout, paint: { "fill-color": C.hover, "fill-opacity": 0.32 } },
      { id: "france-hover-line", type: "line", source: "france", "source-layer": "outlines", filter: ["==", ["get", "id"], ""], minzoom: FRANCE_OUTLINE_ZOOM, layout, paint: { "line-color": C.hover, "line-width": C.hoverWidth } },
      { id: "france-pick-fill", type: "fill", source: "france", "source-layer": "areas", filter, minzoom: 6, maxzoom: FRANCE_OUTLINE_ZOOM, layout, paint: { "fill-color": C.selected, "fill-opacity": 0.53 } },
      { id: "france-pick-line", type: "line", source: "france", "source-layer": "outlines", filter, minzoom: FRANCE_OUTLINE_ZOOM, layout: { ...layout, "line-join": "round" }, paint: { "line-color": C.selected, "line-width": C.selectedWidth } },
      // Names remain visible at country overview zoom. Fills start at 6, so the country view is labels, not an outline with no name.
      { id: "france-overview-label", type: "symbol", source: "france-overview", maxzoom: FRANCE_OVERVIEW_END, layout: { ...layout, "text-field": ["get", "name"], "text-font": [TYPE.semibold], "text-size": TYPE.overviewSize, "text-padding": 12 }, paint: {
        "text-color": sat ? regional : C.ink, "text-halo-color": sat ? C.halo : P.cream, "text-halo-width": 1.8,
      } },
      // Tile labels start at FRANCE_OVERVIEW_END; cru names fill the step just before it (the Beaujolais region view).
      { id: "france-cru-overview-label", type: "symbol", source: "france-cru-overview", minzoom: FRANCE_CRU_LABEL_ZOOM, maxzoom: FRANCE_OVERVIEW_END, layout: { ...layout, "text-field": ["get", "name"], "text-font": [TYPE.bold], "text-size": 11.5, "text-max-width": 0, "text-padding": 1, "text-variable-anchor": ["center", "left", "right", "top", "bottom"], "text-radial-offset": 0.4 }, paint: {
        "text-color": sat ? P.cream : C.ink, "text-halo-color": sat ? ["get", "color"] : P.cream, "text-halo-width": 1.6,
      } },
      { id: "france-label", type: "symbol", source: "france", "source-layer": "labels", minzoom: FRANCE_OVERVIEW_END, layout: { ...layout, "text-field": ["get", "name"], "text-font": ["case", grandCru, ["literal", [TYPE.bold]], ["literal", [TYPE.semibold]]], "text-size": ["interpolate", ["linear"], ["zoom"], 9, 12, 13, 15, 16, 16], "text-padding": 8 }, paint: {
        "text-color": sat ? ["case", grandCru, FRANCE_GRAND_CRU_COLOR, C.text] : C.ink, "text-halo-color": sat ? C.halo : P.cream, "text-halo-width": 1.5,
      } },
    ],
  };
}

import type { ExpressionSpecification as Expr, LayerSpecification } from "maplibre-gl";

// Country fitBounds is capped at z6.9. Switch to individual denominations at z7.
export const REGION_NAMES_END = 7;
export const overviewOpacity = (satellite: boolean) => satellite ? 0.43 : 0.53;
/**
 * Zoom tiers, the same in every country (AGENTS.md, 통합 지도 표준):
 * below REGION_DETAIL_ZOOM only whole regions, from it the official sub-regions (AOC, MGA, UGA, AVA…),
 * from VINEYARD_ZOOM single vineyards and parcels.
 */
export const REGION_DETAIL_ZOOM = 10;
export const VINEYARD_ZOOM = 12;
export const OUTLINE_ZOOM = REGION_DETAIL_ZOOM;

export const BURGUNDY_PALETTE = {
  straw: "#d9c89e", ochre: "#c99850", clay: "#b46149", wine: "#7a1631",
  bronze: "#aa7a3c", rose: "#cf907e", mutedWine: "#a35e71",
};

export const PALETTE = {
  ...BURGUNDY_PALETTE,
  ivory: "#f3ede2", cream: "#fff9ed", charcoal: "#332c28", umber: "#6e5b4b",
  terracotta: "#c47b62", sage: "#879b80", olive: "#a8ab73", pine: "#537b70",
  slate: "#708ca0", blueGrey: "#9bb2ba", shale: "#506778", mauve: "#937788",
  sand: "#dabb94", gold: "#e8bf69", stone: "#a6a09a", chalk: "#eee3cd",
  limestone: "#bdcaca", marl: "#b7c3a1", dust: "#cdc5ba", silt: "#cfb873",
};

export const CARTOGRAPHY = {
  selected: PALETTE.gold, hover: "#f4e5c9", parcel: PALETTE.chalk,
  ink: "#514638", text: PALETTE.cream, halo: PALETTE.charcoal,
  selectedWidth: 3.5, hoverWidth: 1.6,
};

// Published GeoJSON and vector tiles use these values as category keys.
// Keep the identifiers stable for filters and shared scenes.
export const ZONE_KEYS = ["#d9825b", "#78a9d1", "#e6a23c"];
export const CRU_KEYS = ["#7a1631", "#e2a64f"];
export const SOURCE_COLORS: Record<string, string> = {
  [ZONE_KEYS[0]]: PALETTE.terracotta, [ZONE_KEYS[1]]: PALETTE.slate, [ZONE_KEYS[2]]: PALETTE.ochre,
  "#62c4ef": PALETTE.slate, "#ef9278": PALETTE.clay, "#91ce81": PALETTE.sage,
  "#d4a1ef": PALETTE.mauve, "#f1c362": PALETTE.ochre, "#ffdc96": PALETTE.gold,
  "#e8ad66": PALETTE.ochre, "#68c9bd": PALETTE.pine, "#ec94ac": PALETTE.mutedWine,
  "#b9a5ee": PALETTE.mauve, "#c2d580": PALETTE.olive,
  "#60a6b4": PALETTE.slate, "#c49b3f": PALETTE.bronze, "#a4779b": PALETTE.mutedWine,
  "#c66d4d": PALETTE.clay, "#a583b2": PALETTE.mauve, "#4d9276": PALETTE.pine,
  "#658eb7": PALETTE.slate, [CRU_KEYS[1]]: PALETTE.ochre, [CRU_KEYS[0]]: PALETTE.wine,
};
export function sourceColor(fallback: string): Expr {
  return ["match", ["get", "color"], ...Object.entries(SOURCE_COLORS).flat(), fallback] as unknown as Expr;
}

export const TYPE = {
  regular: "Source Sans Pro Regular", semibold: "Source Sans Pro Semibold",
  bold: "Source Sans Pro Bold", italic: "Source Sans Pro Italic",
  overviewSize: ["interpolate", ["linear"], ["zoom"], 5, 13, 9, 18] as Expr,
  origin: {"text-max-width": 0, "text-transform": "none", "text-letter-spacing": 0.12} as const,
  localSize: ["interpolate", ["linear"], ["zoom"], 8, 12, 13, 15, 16, 16] as Expr,
  blur: 0.65,
};

export function labelStyle(layer: LayerSpecification, satellite: boolean): LayerSpecification {
  if (layer.type !== "symbol" || !layer.layout?.["text-field"]) return layer;
  const origin = /^(region|region-origin|france-overview|cp-district|ava-parent)-label$/.test(layer.id)
    || (layer.id.endsWith("-boundary-label") && !layer.id.endsWith("-municipal-boundary-label"));
  const local = /^(ava|cp-commune|village|priorat|france|rh|bx)-label$/.test(layer.id)
    || layer.id.endsWith("-municipal-boundary-label");
  return {...layer, layout: {...layer.layout, ...(origin ? {...TYPE.origin, "text-size": TYPE.overviewSize} : {}),
    ...(local ? {"text-size": TYPE.localSize, "text-max-width": 0} : {})},
    paint: {...layer.paint, "text-halo-blur": TYPE.blur,
      "text-halo-width": layer.paint?.["text-halo-width"] ?? 1,
      "text-halo-color": satellite ? PALETTE.charcoal : PALETTE.ivory,
      ...(!satellite && layer.id !== "domaine-registration" ? {"text-color": CARTOGRAPHY.ink} : {})}};
}

// Keep camera expressions outermost when adjusting a zoom-dependent property.
export function mapStops(value: unknown, adjust: (output: unknown) => Expr): Expr {
  if (Array.isArray(value) && value[0] === "interpolate" && value[2][0] === "zoom") {
    return value.map((v, i) => i >= 4 && i % 2 === 0 ? adjust(v) : v) as Expr;
  }
  return adjust(value);
}

export function withCasing(layer: LayerSpecification, satellite: boolean): LayerSpecification[] {
  if (layer.type !== "line" || !/^(aoc|bx|bx-parent|rh|france|france-detail|.+-boundary|.+-geography)-outline$/.test(layer.id)) return [layer];
  return [{...layer, id: layer.id + "-casing", paint: {...layer.paint,
    "line-color": satellite ? PALETTE.charcoal : PALETTE.ivory,
    "line-width": mapStops(layer.paint?.["line-width"] ?? 1, w => ["+", w as number, 1.4]),
    "line-opacity": mapStops(layer.paint?.["line-opacity"] ?? 1, o => ["*", o as number, satellite ? 0.48 : 0.84]),
  }}, layer];
}

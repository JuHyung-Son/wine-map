import type { ExpressionSpecification as Expr, Map as MLMap } from "maplibre-gl";
import { mapStops, CRU_KEYS, OUTLINE_ZOOM, ZONE_KEYS } from "./cartography";
import { PRIORAT_LEGEND_KEYS } from "../priorat";
import { GRADES, gradeIndex } from "../grades";
import { REGION_LIST, regionGeographies, type LegendRow, type RegionConfig } from "../regions";
import { RHONE_CATEGORIES } from "../rhone";
import { BX_REGION_LEGEND, type LayerToggles } from "./extraLayers";

export interface LegendFilterState {
  hidden: string[];
  boundary: "fill" | "outline";
  parents: boolean;
}
export const DEFAULT_LEGEND_FILTERS: LegendFilterState = { hidden: [], boundary: "fill", parents: true };

interface ToggleTarget {
  row: LegendRow;
  color: string;
  key: string;
  layers: string[];
  match: Expr;
}

const equal = (property: string, value: string | number): Expr => ["==", ["get", property], value];
const pair = (source: string) => [source + "-fill", source + "-outline"];

export function legendToggleTargets(r: RegionConfig): ToggleTarget[] {
  const row = r.classification === "cru" ? r.pointLegend! : r.areaLegend;
  const target = (color: string, id: string, layers: string[], match: Expr): ToggleTarget =>
    ({ row, color, key: row.name + ":" + id, layers, match });
  const fr = r.france;
  if (fr && row.items.length > 1) {
    const special: Expr = fr.crus
      ? ["in", ["get", "id"], ["literal", fr.crus.items.map(item => item.id)]]
      : ["boolean", ["get", "grand_cru"], false];
    const region = equal("region", r.id);
    return [
      target(fr.color, r.id, r.legendLayers, ["all", region, ["!", special]]),
      target(row.items[1][0], r.id + "-cru", r.legendLayers, ["all", region, special]),
    ];
  }
  switch (r.classification) {
    case "grade":
      return GRADES.map((g, i) => target(row.items[i][0], g, ["aoc-fill"], equal("g", gradeIndex[g])));
    case "category":
      return Object.keys(RHONE_CATEGORIES).map((c, i) => target(row.items[i][0], c, r.legendLayers, equal("c", c)));
    case "district":
      return BX_REGION_LEGEND.map(([id], i) => target(row.items[i][0], id, [...pair("bx"), "bx-exclusive-fill"], equal("r", id)));
    case "cru":
      return row.items.map(([color], i) => {
        const key = CRU_KEYS[i];
        return target(color, key, r.pointLegendLayers!, equal("color", key));
      });
    case "zone":
      return row.items.slice(1).map(([color], i) => {
        const key = ZONE_KEYS[i];
        return target(color, key, r.legendLayers, equal("color", key));
      });
    case "do": {
      const origins = ["rias-baixas", "ribeira-sacra", "ribeiro", "valdeorras", "monterrei"];
      const layers = [...r.legendLayers, ...pair(r.geographicalBoundaries!.id + "-geography")];
      return row.items.map(([color], i) => target(color, origins[i], layers, equal("origin_id", origins[i])));
    }
    case "village":
      return row.items.map(([color], i) => target(color, PRIORAT_LEGEND_KEYS[i], r.legendLayers, equal("color", color)));
    default:
      return [];
  }
}

// The viewport can span several regions, regardless of the navigation tab.
const targets = REGION_LIST.flatMap(legendToggleTargets);
export function withLegendKeys(r: RegionConfig, row: LegendRow, detail = false): LegendRow {
  const keys: Record<string, string> = {};
  for (const t of targets) {
    if (t.row !== row) continue;
    const color = detail && r.france?.color === t.color ? r.france.detailColor ?? t.color : t.color;
    keys[color] = t.key;
  }
  return Object.keys(keys).length ? { ...row, toggleKeys: keys } : row;
}

export const classificationFills = new Set(["aoc-fill", "rh-fill", "bx-fill", "bx-exclusive-fill", "france-fill",
  "cp-commune", "cp-cru-fill", "ava-region-fill", "priorat-fill", "priorat-classified-fill"]);
const parents = new Map<string, Expr | true>([
  ["ava-outline", ["boolean", ["get", "broad"], false]],
  ["ava-parent-label", true], ["bx-parent-outline", true],
]);
for (const r of REGION_LIST) {
  if (r.boundary) classificationFills.add(r.id + "-boundary-fill");
  for (const g of regionGeographies(r)) classificationFills.add(g.id + "-geography-fill");
  if (r.classification === "zone" || (r.classification === "gi" && r.geographicalBoundaries)) {
    for (const id of pair(r.id + "-boundary")) {
      // The DOCa ring is the only Rioja feature without a zone colour.
      parents.set(id, r.classification === "zone" ? ["!", ["has", "color"]] : true);
    }
  }
}

const outlines = ["ava-outline", "bx-parent-outline", ...[...classificationFills].map(id => id.replace(/-fill$/, "") + "-outline")]
  .flatMap(id => [id, id + "-casing"]);

/** Without fills the outlines are the only boundaries left, so they also cover the overview zooms. */
function setOutlineZooms(map: MLMap, boundary: LegendFilterState["boundary"]) {
  const [from, to] = boundary === "outline" ? [OUTLINE_ZOOM, 0] : [0, OUTLINE_ZOOM];
  for (const id of outlines) {
    const layer = map.getLayer(id);
    // Finer tiers and files that are not loaded yet start at other zooms.
    if (layer?.minzoom === from) map.setLayerZoomRange(id, to, layer.maxzoom!);
  }
}

export function legendControls(visible: string[]) {
  return {
    boundary: visible.some(id => classificationFills.has(id) || classificationFills.has(id.replace(/-outline$/, "-fill")) ||
      id === "ava-fill" || id === "ava-outline" || id === "cp-commune-outline" || id === "bx-parent-outline"),
    parents: visible.some(id => parents.has(id) || id === "ava-fill" || id === "bx-fill" || id === "bx-exclusive-fill" || id === "bx-outline"),
  };
}

// MapLibre requires zoom interpolation at the root. Mask its outputs, not the camera expression.
function masked(original: unknown, conditions: Expr[]): Expr {
  const hidden = conditions.length === 1 ? conditions[0] : ["any", ...conditions];
  return mapStops(original ?? 1, value => ["*", value as number, ["case", hidden as Expr, 0, 1]]);
}

type Opacity = "fill-opacity" | "line-opacity" | "text-opacity";
const originals = new WeakMap<MLMap, Map<string, number | Expr | undefined>>();

export function resetLegendPaint(map: MLMap) {
  originals.delete(map);
}

export function applyLegendFilters(map: MLMap, _region: RegionConfig, f: LegendFilterState, layers: LayerToggles) {
  setOutlineZooms(map, f.boundary);
  const saved = originals.get(map) ?? new Map<string, number | Expr | undefined>();
  originals.set(map, saved);
  const masks = new Map<string, Expr[] | true>();
  function hide(id: string, match: Expr | true) {
    if (!(id.startsWith("cp-cru-") ? layers.crus : layers.grades)) return;
    if (id.endsWith("-outline")) hide(id + "-casing", match);
    const current = masks.get(id);
    if (current !== true) masks.set(id, match === true ? true : [...(current ?? []), match]);
  }
  if (f.boundary === "outline") for (const id of classificationFills) hide(id, true);
  if (!f.parents) parents.forEach((match, id) => hide(id, match));
  for (const t of targets) {
    if (f.hidden.includes(t.key)) for (const id of t.layers) hide(id, t.match);
  }
  for (const id of new Set([...saved.keys(), ...masks.keys()])) {
    if (!map.getLayer(id)) continue;
    const property: Opacity = classificationFills.has(id) ? "fill-opacity" : id === "ava-parent-label" ? "text-opacity" : "line-opacity";
    if (!saved.has(id)) {
      saved.set(id, map.getPaintProperty(id, property) as number | Expr | undefined);
      // Terrain caches the first frame of a fade. Apply both hide and restore in one frame.
      map.setPaintProperty(id, `${property}-transition`, { duration: 0, delay: 0 });
    }
    const original = saved.get(id);
    const mask = masks.get(id);
    map.setPaintProperty(id, property, mask === true ? 0 : mask ? masked(original, mask) : original);
    if (!mask) saved.delete(id);
  }
}

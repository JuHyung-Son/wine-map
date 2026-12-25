import type { LayerSpecification, Map as MLMap } from "maplibre-gl";
import { expect, it, vi } from "vitest";
import { REGIONS } from "../regions";
import { OUTLINE_ZOOM } from "./cartography";
import { DEFAULT_LAYERS } from "./extraLayers";
import { visibleLegendRows } from "./legend";
import { compose, EMPTY_FC, EMPTY_PICK, satelliteStyle } from "./style";
import { applyLegendFilters, DEFAULT_LEGEND_FILTERS as defaults, legendControls, legendToggleTargets, resetLegendPaint } from "./legendFilters";
import { VIEWPORT_SOURCES } from "./viewportSources";

function fixture(initial: Record<string, unknown>) {
  const paint = { ...initial };
  const writes: string[] = [];
  const transitions: Record<string, unknown> = {};
  // No filter or layout methods: changing either would fail the test.
  const map = {
    getLayer: (id: string) => id in paint,
    getPaintProperty: (id: string) => paint[id],
    setPaintProperty: (id: string, property: string, value: unknown) => {
      if (property.endsWith("-transition")) {
        transitions[id + ":" + property] = value;
        return;
      }
      writes.push(id + ":" + property);
      paint[id] = value;
    },
  } as unknown as MLMap;
  return { map, paint, writes, transitions };
}

it("keeps zoom stops at the root, composes classes and restores the exact original", () => {
  const zoom = ["interpolate", ["linear"], ["zoom"], 7, 0.5, 13, ["match", ["get", "g"], 3, 0.6, 0.2]];
  const { map, paint, writes, transitions } = fixture({"aoc-fill":zoom, "aoc-outline":0.9});
  const apply = (hidden: string[]) => applyLegendFilters(map, REGIONS.burgundy, {...defaults, hidden}, DEFAULT_LAYERS);
  apply([]);
  expect(writes).toEqual([]);
  apply(["등급:grand", "등급:regional"]);
  const mask = ["case", ["any", ["==", ["get", "g"], 3], ["==", ["get", "g"], 0]], 0, 1];
  expect(paint["aoc-fill"]).toEqual([...zoom.slice(0,4), ["*",0.5,mask], 13, ["*",zoom[6],mask]]);
  apply(["등급:premier"]);
  expect(JSON.stringify(paint)).not.toContain('"any"');
  apply([]);
  expect(paint["aoc-fill"]).toEqual(zoom);
  expect(transitions).toEqual({"aoc-fill:fill-opacity-transition": {duration:0, delay:0}});
  expect(new Set(writes)).toEqual(new Set(["aoc-fill:fill-opacity"]));
});

it.each([
  ["burgundy", 2, "aoc-fill", "g", 1],
  ["rhone", 2, "rh-outline", "c", "named-villages"],
  ["bordeaux", 1, "bx-exclusive-fill", "r", "graves"],
  ["champagne", 0, "cp-cru-fill", "color", "#7a1631"],
  ["rioja", 0, "rioja-boundary-outline", "color", "#d9825b"],
  ["galicia", 1, "galicia-subzones-geography-outline", "origin_id", "ribeira-sacra"],
  ["priorat", 0, "priorat-outline-casing", "color", "#dabb94"],
] as const)("links %s legend keys to map properties even after panning", (id, index, layer, field, value) => {
  const region = REGIONS[id];
  const target = legendToggleTargets(region)[index];
  const rows = visibleLegendRows({layers:[...region.legendLayers,...(region.pointLegendLayers ?? [])],avaRegions:[]}, "atlas", {});
  expect(rows.find(row => row.name === target.row.name)?.toggleKeys?.[target.color]).toBe(target.key);
  const {map,paint} = fixture({[layer]:0.9});
  applyLegendFilters(map, REGIONS.napa, {...defaults,hidden:[target.key]}, DEFAULT_LAYERS);
  expect(paint[layer]).toEqual(["*", 0.9, ["case", ["==", ["get",field],value], 0, 1]]);
});

it("merges French keys, scopes cru masks by region and preserves keys across detail colours", () => {
  const visible = { layers:["france-fill"], avaRegions:[], franceRegions:["beaujolais","alsace"], franceGrandCru:true, franceCru:true };
  const [detail] = visibleLegendRows({...visible,franceDetail:true}, "atlas", {});
  const [overview] = visibleLegendRows(visible, "satellite", {});
  expect(detail.toggleKeys?.["#aa7a3c"]).toBe(overview.toggleKeys?.["#c99850"]);
  expect(Object.keys(detail.toggleKeys!)).toHaveLength(4);
  const {map,paint} = fixture({"france-fill":1});
  applyLegendFilters(map, REGIONS.alsace, {...defaults,hidden:Object.values(detail.toggleKeys!)}, DEFAULT_LAYERS);
  const mask = JSON.stringify(paint);
  expect(mask).toContain('"grand_cru"');
  expect(mask).toContain('"region"],"alsace"');
  expect(mask).toContain('"region"],"beaujolais"');
  for (const cru of REGIONS.beaujolais.france!.crus!.items) expect(mask).toContain(cru.id);
});

it("leaves AVA hit areas, picks and local lines intact and hides only broad strokes and labels", () => {
  const {map,paint,writes} = fixture({"ava-fill":0,"ava-region-fill":0.5,"ava-outline":1,"ava-outline-casing":1,
    "ava-parent-label":undefined,"ava-label":1,"ava-pick":1,"bx-parent-hit":0});
  applyLegendFilters(map, REGIONS.napa, {...defaults,parents:false,boundary:"outline"}, DEFAULT_LAYERS);
  expect(paint["ava-region-fill"]).toBe(0);
  expect(paint["ava-outline"]).toEqual(["*",1,["case",["boolean",["get","broad"],false],0,1]]);
  expect(paint["ava-outline-casing"]).toEqual(paint["ava-outline"]);
  expect(paint["ava-parent-label"]).toBe(0);
  expect(writes.sort()).toEqual(["ava-outline-casing:line-opacity","ava-outline:line-opacity","ava-parent-label:text-opacity","ava-region-fill:fill-opacity"]);
  applyLegendFilters(map, REGIONS.napa, defaults, DEFAULT_LAYERS);
  expect(paint["ava-parent-label"]).toBeUndefined();
});

it("hides nested parents, not Australian children, Italian DOCG or Rioja zones", () => {
  const {map,paint} = fixture({"barossa-boundary-fill":0.3,"barossa-boundary-outline":1,
    "barossa-subregions-geography-fill":0.2,"barolo-boundary-fill":0.4,"bx-parent-outline":0.95,"rioja-boundary-outline":undefined});
  applyLegendFilters(map, REGIONS.barossa, {...defaults,parents:false}, DEFAULT_LAYERS);
  expect(paint).toMatchObject({"barossa-boundary-fill":0,"barossa-boundary-outline":0,"barossa-subregions-geography-fill":0.2,
    "barolo-boundary-fill":0.4,"bx-parent-outline":0,"rioja-boundary-outline":["*",1,["case",["!",["has","color"]],0,1]]});
  expect(legendControls(["barolo-boundary-outline"])).toEqual({boundary:true,parents:false});
  expect(legendControls(["barossa-boundary-outline"])).toEqual({boundary:true,parents:true});
  expect(legendControls(["geol-fill"])).toEqual({boundary:false,parents:false});
});

it("respects independent crus visibility and refreshes originals after style replacement", () => {
  const {map,paint} = fixture({"cp-commune":0.3,"cp-cru-fill":0.8});
  const outline = {...defaults,boundary:"outline" as const};
  applyLegendFilters(map, REGIONS.champagne, outline, {...DEFAULT_LAYERS,grades:false});
  expect(paint).toEqual({"cp-commune":0.3,"cp-cru-fill":0});
  resetLegendPaint(map);
  paint["cp-cru-fill"] = 0.4;
  applyLegendFilters(map, REGIONS.champagne, outline, DEFAULT_LAYERS);
  applyLegendFilters(map, REGIONS.champagne, defaults, DEFAULT_LAYERS);
  expect(paint).toEqual({"cp-commune":0.3,"cp-cru-fill":0.4});
});

it("keeps every configured class addressable without making single-colour rows interactive", () => {
  for (const region of [REGIONS.napa, REGIONS.barossa, REGIONS.barolo, REGIONS.loire]) {
    expect(legendToggleTargets(region)).toEqual([]);
  }
  const rows = visibleLegendRows({layers:["aoc-fill","rioja-boundary-outline","chateau-dot"],avaRegions:[]}, "atlas", {});
  expect(Object.keys(rows.find(row => row.name === "등급")!.toggleKeys!)).toHaveLength(4);
  const rioja = rows.find(row => row.name === "DOCa·지역 경계")!;
  expect(Object.keys(rioja.toggleKeys!)).toEqual(rioja.items.slice(1).map(([color]) => color));
  expect(rows.find(row => row.name === "샤토 등급")!.toggleKeys).toBeUndefined();
  expect(legendControls(["bx-parent-outline"])).toEqual({boundary:true, parents:true});
});

it("masks a district casing with its stroke and restores live opacity after outline mode", () => {
  const scaled = ["*",0.4,["number",["global-state","fillScale"]]];
  const {map,paint} = fixture({"bx-fill":scaled,"bx-outline":0.9,"bx-outline-casing":0.45});
  const hidden = [legendToggleTargets(REGIONS.bordeaux)[0].key];
  applyLegendFilters(map,REGIONS.bordeaux,{...defaults,hidden,boundary:"outline"},DEFAULT_LAYERS);
  expect(paint["bx-fill"]).toBe(0);
  for (const key of ["bx-outline","bx-outline-casing"]) expect(JSON.stringify(paint[key])).toContain('"medoc"');
  applyLegendFilters(map,REGIONS.bordeaux,defaults,DEFAULT_LAYERS);
  expect(paint).toEqual({"bx-fill":scaled,"bx-outline":0.9,"bx-outline-casing":0.45});
});

it("draws the overview outlines from every zoom in outline mode only", () => {
  const style = compose(satelliteStyle(), "satellite", {
    origin: "http://127.0.0.1:8090", selected: null, terrain: true, franceAvailable: true, regions: EMPTY_FC, analysis: "none", compare: [],
    profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
    loadedSources: new Map(VIEWPORT_SOURCES.map(s => [s.id, s.url])),
  });
  const original = new Map(style.layers.map(l => [l.id, [l.minzoom, l.maxzoom]]));
  const live = new Map<string, LayerSpecification>(style.layers.map(l => [l.id, { ...l }]));
  const setLayerZoomRange = vi.fn((id: string, minzoom: number, maxzoom?: number) => { Object.assign(live.get(id)!, { minzoom, ...(maxzoom == null ? {} : { maxzoom }) }); });
  const map = { getLayer: (id: string) => live.get(id), getPaintProperty: () => 1, setPaintProperty: () => {}, setLayerZoomRange } as unknown as MLMap;
  const zooms = () => new Map([...live].map(([id, l]) => [id, [l.minzoom, l.maxzoom]]));
  const apply = (boundary: "fill" | "outline") => applyLegendFilters(map, REGIONS.champagne, { ...defaults, boundary }, DEFAULT_LAYERS);
  apply("fill");
  expect(setLayerZoomRange).not.toHaveBeenCalled();
  apply("outline");
  const lowered = zooms();
  for (const name of ["cp-commune", "aoc", "france", "bx", "bx-parent", "rh", "ava", "priorat", "rioja-boundary", "galicia-subzones-geography"]) {
    for (const id of [name + "-outline", name + "-outline-casing"]) expect(lowered.get(id), id).toEqual([0, original.get(id)![1]]);
  }
  expect(lowered.get("cp-cru-outline")![0]).toBe(0);
  expect(lowered.get("france-outline")![1]).toBe(12);
  // Picks, hovers, selections and the finer tiers keep their own zooms.
  for (const [id, zoom] of original) if (!/-outline(-casing)?$/.test(id) || zoom[0] !== OUTLINE_ZOOM || id.startsWith("selection-")) expect(lowered.get(id), id).toEqual(zoom);
  apply("fill");
  expect(zooms()).toEqual(original);
});

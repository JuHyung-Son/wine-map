import { createExpression, groupByLayout, latest } from "@maplibre/maplibre-gl-style-spec";
import type { LayerSpecification, Map as MLMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { applyToggles, DEFAULT_LAYERS } from "./extraLayers";
import { compose, EMPTY_FC, EMPTY_PICK, type Overlays } from "./style";

const OUTLINES = ["aoc-outline-casing", "aoc-outline", "aoc-hover"];
function composed(grades: boolean) {
  const overlays: Overlays = { origin: "", selected: null, terrain: false, regions: EMPTY_FC, analysis: "none", compare: [],
    profile: EMPTY_FC, pick: EMPTY_PICK, layers: { ...DEFAULT_LAYERS, grades }, chateaux: EMPTY_FC, domaines: EMPTY_FC };
  return compose({ version: 8, sources: {}, layers: [] }, "satellite", overlays).layers;
}

describe("climat hover outline", () => {
  it.each([true, false])("shares the lines of the climat outlines (grades %s)", grades => {
    const groups = groupByLayout(composed(grades) as never) as LayerSpecification[][];
    expect(groups.find(group => group.some(l => l.id === "aoc-hover"))!.map(l => l.id)).toEqual(OUTLINES);
  });

  it("is drawn for the climat under the cursor only", () => {
    const paint = composed(true).find(l => l.id === "aoc-hover")!.paint as Record<string, unknown>;
    const { result, value } = createExpression(paint["line-opacity"], (latest as never as Record<string, Record<string, never>>).paint_line["line-opacity"]);
    expect(result).toBe("success");
    const opacity = (g: number, state: object) =>
      (value as { evaluate(...args: unknown[]): number }).evaluate({ zoom: 13 }, { type: "LineString", properties: { g } }, state);
    for (const g of [0, 1, 2, 3]) expect([opacity(g, {}), opacity(g, { hover: false })]).toEqual([0, 0]);
    expect([0, 1, 2, 3].map(g => opacity(g, { hover: true }))).toEqual([0.5, expect.closeTo(0.675), 0.85, 0.85]);
  });

  it("is switched with the grades, so that the lines stay shared", () => {
    const visibility: Record<string, string> = Object.fromEntries(composed(true).map(l => [l.id, "visible"]));
    const map = {
      getLayer: (id: string) => id in visibility ? {} : undefined, getStyle: () => ({ layers: Object.keys(visibility).map(id => ({ id })) }),
      getLayoutProperty: (id: string) => visibility[id], setLayoutProperty: (id: string, _: string, value: string) => { visibility[id] = value; },
      setPaintProperty: vi.fn(), getPitch: () => 0,
    } as unknown as MLMap;
    for (const [grades, expected] of [[false, "none"], [true, "visible"]] as const) {
      applyToggles(map, { ...DEFAULT_LAYERS, grades });
      expect(OUTLINES.map(id => visibility[id])).toEqual(OUTLINES.map(() => expected));
    }
  });
});

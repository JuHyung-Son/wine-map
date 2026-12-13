import { expect, it } from "vitest";
import { areaLayers, DEFAULT_LAYERS } from "./extraLayers";

it("keeps a village AOC wash above the district-only fill and draws broader names as outlines", () => {
  const layers = areaLayers(false, DEFAULT_LAYERS);
  const ids = layers.map(layer => layer.id);
  expect(ids.indexOf("bx-exclusive-fill")).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf("bx-exclusive-fill")).toBeLessThan(ids.indexOf("bx-fill"));
  expect(ids).toEqual(expect.arrayContaining(["bx-parent-hit", "bx-parent-outline", "bx-outline"]));
  const fill = layers.find(layer => layer.id === "bx-fill");
  if (fill?.type !== "fill") throw new Error("bx-fill missing");
  const opacity = fill.paint?.["fill-opacity"] as unknown[];
  expect(opacity[opacity.indexOf(8) + 1]).toEqual(["match", ["get", "t"], 2, 0.45, 0]);
  expect(layers.find(layer => layer.id === "bx-parent-hit")?.paint).toMatchObject({ "fill-opacity": 0 });
  const hidden = areaLayers(false, { ...DEFAULT_LAYERS, grades: false });
  for (const id of ["bx-exclusive-fill", "bx-fill", "bx-parent-hit", "bx-parent-outline"]) {
    expect(hidden.find(layer => layer.id === id)?.layout?.visibility).toBe("none");
  }
});

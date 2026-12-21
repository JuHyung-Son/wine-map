import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";
import { wineryCopy } from "../locales/winery";
import { estateStyle } from "./estate";

it("uses only terrain and official climat sources, with four sample sites", () => {
  const style = estateStyle("http://127.0.0.1:8090");
  expect(validateStyleMin(style).map(error => error.message)).toEqual([]);
  expect(Object.keys(style.sources).sort()).toEqual(["climats", "hillshade", "terrain"]);
  expect(style.terrain?.source).toBe("terrain");
  expect(style.layers.find(layer => layer.id === "sun")).toMatchObject({type: "hillshade"});
  expect(style.layers.find(layer => layer.id === "selected")).toMatchObject({
    source: "climats", "source-layer": "aoc",
    filter: ["in", ["get", "id"], ["literal", [
      "gevrey-chambertin-premier-cru-champeaux", "morey-saint-denis-premier-cru-clos-des-ormes",
      "chambolle-musigny-premier-cru-aux-beaux-bruns", "vosne-romanee-premier-cru-aux-malconsorts",
    ]]],
  });
  for (const copy of Object.values(wineryCopy)) {
    expect(copy.notes).toHaveLength(4);
    expect(Object.values(copy).flat().every(text => text.trim())).toBe(true);
  }
});

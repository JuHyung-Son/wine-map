import { expect, it, vi } from "vitest";
import type { Map as MLMap } from "maplibre-gl";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { buildingLayers, DEFAULT_LAYERS, syncExtrusions } from "./extraLayers";

it("extrudes only buildings at detail zoom", () => {
  const layers = buildingLayers(false);
  expect(layers).toMatchObject([
    { id: "buildings-3d", minzoom: 13.5, "source-layer": "building" },
  ]);
  expect(validateStyleMin({ version: 8, sources: {openfreemap: {type:"vector", url:"https://tiles.openfreemap.org/planet"}}, layers })).toEqual([]);
});

it("raises buildings only on a tilted map with the toggle on", () => {
  let pitch = 14, visibility = "none";
  const set = vi.fn((_id:string, _:string, value:string) => { visibility = value; });
  const map = {
    getLayer: () => ({}), getPitch: () => pitch, getLayoutProperty: () => visibility, setLayoutProperty: set,
  } as unknown as MLMap;
  syncExtrusions(map, DEFAULT_LAYERS);
  expect(set).not.toHaveBeenCalled();
  pitch = 15;
  syncExtrusions(map, DEFAULT_LAYERS);
  syncExtrusions(map, DEFAULT_LAYERS);
  expect(set).toHaveBeenCalledExactlyOnceWith("buildings-3d", "visibility", "visible");
  syncExtrusions(map, {...DEFAULT_LAYERS,buildings3d:false});
  expect(visibility).toBe("none");
});

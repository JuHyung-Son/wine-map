import { expect, it, vi } from "vitest";
import type { Map as MLMap } from "maplibre-gl";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { buildingLayers, DEFAULT_LAYERS, forestFilter, syncExtrusions } from "./extraLayers";

it("uses detail-only extrusions and accepts a measured canopy exclusion mask", () => {
  const layers = buildingLayers(false, false);
  expect(layers).toMatchObject([
    { id: "forest-3d", minzoom: 13, "source-layer": "landcover", filter: ["==", ["get","class"], "wood"] },
    { id: "buildings-3d", minzoom: 13.5, "source-layer": "building" },
  ]);
  const forest = layers[0];
  if (forest.type !== "fill-extrusion") throw Error("missing forest");
  forest.filter = forestFilter([[[[4,47],[5,47],[5,48],[4,48],[4,47]]]]);
  expect(validateStyleMin({ version: 8, sources: {openfreemap: {type:"vector", url:"https://tiles.openfreemap.org/planet"}}, layers })).toEqual([]);
});

it("switches IGN at z15 without stacking, respects pitch, atlas and independent toggles", () => {
  let pitch = 14, zoom = 14, lng = 4.95, ign = true;
  const visibility = new Map<string,string>();
  const set = vi.fn((id:string, _:string, value:string) => visibility.set(id,value));
  const map = {
    getLayer: (id:string) => id !== "bati-3d" || ign,
    getPitch: () => pitch, getZoom: () => zoom, getCenter: () => ({lng,lat:47.1}),
    getLayoutProperty: (id:string) => visibility.get(id), setLayoutProperty: set,
  } as unknown as MLMap;
  const visible = (layers = DEFAULT_LAYERS) => {
    syncExtrusions(map, layers);
    return [...visibility].filter(([,v]) => v === "visible").map(([id]) => id);
  };
  expect(visible()).toEqual([]);
  pitch = 15;
  expect(visible()).toEqual(["buildings-3d","forest-3d"]);
  zoom = 15;
  expect(visible()).toEqual(["bati-3d","forest-3d"]);
  set.mockClear();
  visible();
  expect(set).not.toHaveBeenCalled();
  lng = -122;
  expect(visible({...DEFAULT_LAYERS,forest3d:false})).toEqual(["buildings-3d"]);
  lng = 4.95;
  ign = false;
  expect(visible()).toEqual(["buildings-3d","forest-3d"]);
  expect(visible({...DEFAULT_LAYERS,buildings3d:false})).toEqual(["forest-3d"]);
});

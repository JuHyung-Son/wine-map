import { expect, it } from "vitest";
import { readScene, sceneURL } from "../../src/scenes";
import { REGIONS } from "../../src/regions";
import { DEFAULT_LAYERS } from "../../src/map/extraLayers";
import { MAX_BOUNDS } from "../../src/map/style";
import { parseRequest, sceneQuery } from "./contract.mjs";

const camera = { center: [3.8, 47.8], zoom: 14, pitch: 60, bearing: 0 };
const png = { format: "png", width: 1080, height: 1920, scene: { camera } };
const mp4 = { ...png, format: "mp4", duration: 4 };
const pin = { id: "a", title: "Domaine", memo: "", position: [3.7, 47.9] };

it("defaults to smooth camera elevation and accepts both modes", () => {
  expect(parseRequest(mp4).scene.cameraElevation).toBe("smooth");
  for (const cameraElevation of ["smooth", "terrain"]) {
    const { scene } = parseRequest({ ...mp4, scene: { camera, endCamera: camera, terrain: true, cameraElevation } });
    expect(scene.cameraElevation).toBe(cameraElevation);
    expect(parseRequest({ ...png, scene: { camera, cameraElevation } }).scene.cameraElevation).toBe(cameraElevation);
  }
});

it("uses the app's region IDs, layer defaults, scene URL and annotation format", () => {
  for (const region of Object.keys(REGIONS)) {
    const { scene } = parseRequest({ ...png, scene: { camera, region, annotations: [pin] } });
    expect(scene).toMatchObject({ region, basemap: "plan", terrain: false, lang: "ko", showUI: false, layers: DEFAULT_LAYERS });
    const url = new URL(sceneURL("http://127.0.0.1", { ...scene, camera }));
    expect(readScene(sceneQuery(scene, camera))).toEqual(readScene(url.search));
    expect(readScene(url.search)).toEqual({
      region, camera, analysis: "none", basemap: "plan", terrain: false,
      lang: "ko", layers: DEFAULT_LAYERS, annotations: [pin],
    });
  }
});

it("accepts map bounds and merges partial layers without filling event patches", () => {
  const events = [{ t: 1, selectAppellation: "a" }, { t: 1, setLayers: { soil: false } }, { t: 2, clearSelection: true }];
  const { scene } = parseRequest({
    ...mp4, width: 1920, height: 1080, duration: 2.5,
    scene: {
      camera: { ...camera, center: MAX_BOUNDS.slice(0, 2) },
      endCamera: { ...camera, center: MAX_BOUNDS.slice(2) },
      terrain: true, terrainExaggeration: 1.6, basemap: "satellite", lang: "en",
      layers: { soil: true, soilOpacity: 0.3 }, events,
    },
  });
  expect(scene.layers).toEqual({ ...DEFAULT_LAYERS, soil: true, soilOpacity: 0.3 });
  expect(scene.events).toEqual(events);
  expect(scene.path.map(point => point.t)).toEqual([0, 2.5]);
});

it.each([
  [{ format: "gif" }, "format"], [{ width: 1920 }, "size"],
  [{ height: 720 }, "size"], [{ duration: 0.99 }, "duration"],
  [{ duration: 31 }, "duration"], [{ duration: 1.01 }, "frames"],
  [{ format: "png" }, "duration"], [{ extra: 1 }, "unknown field"],
  [{ scene: null }, "scene"],
])("rejects invalid output %j", (patch, reason) => {
  expect(() => parseRequest({ ...mp4, ...patch })).toThrow(reason);
});

it.each([
  [{ center: [20, 46] }, "center[0]"], [{ center: [3, 50] }, "center[1]"],
  [{ zoom: 6.9 }, "zoom"], [{ zoom: 18.1 }, "zoom"], [{ pitch: 76 }, "pitch"],
  [{ bearing: -361 }, "bearing"], [{ pitch: "60" }, "pitch"], [{ t: 0 }, "unknown field"],
])("checks camera %j", (patch, reason) => {
  expect(() => parseRequest({ ...png, scene: { camera: { ...camera, ...patch } } })).toThrow(reason);
});

it.each([
  [{ basemap: "plain" }, "basemap"], [{ lang: "fr" }, "lang"], [{ terrain: 1 }, "terrain"],
  [{ cameraElevation: "fixed" }, "scene.cameraElevation must be one of: smooth, terrain"],
  [{ cameraElevation: null }, "scene.cameraElevation must be one of: smooth, terrain"],
  [{ terrainExaggeration: 1.6 }, "terrain:true"], [{ selectionKind: "other" }, "selectionKind"],
  [{ layers: { soilOpacity: 1.01 } }, "soilOpacity"], [{ layers: { test: true } }, "unknown field"],
  [{ annotations: [pin, pin] }, "unique"], [{ annotations: [{ ...pin, other: 1 }] }, "unknown field"],
  [{ orbit: { bearingPerSecond: 361 } }, "bearingPerSecond"],
  [{ events: [{ t: 4, clearSelection: true }] }, "events[0].t"],
  [{ events: [{ t: 2, clearSelection: true }, { t: 1, selectAppellation: "a" }] }, "previous event"],
  [{ events: [{ t: 1, clearSelection: true, setLayers: {} }] }, "one action"],
  [{ events: [{ t: 1, setLayers: { soil: 1 } }] }, "setLayers.soil"],
  [{ path: [] }, "combined"],
])("rejects invalid scene %j", (patch, reason) => {
  expect(() => parseRequest({ ...mp4, scene: { camera, ...patch } })).toThrow(reason);
});

it.each([[1, 2], [0, 0], [0, 3, 2], [0, 5], [0]])("rejects invalid waypoint times", (...times) => {
  const path = times.map(t => ({ ...camera, t }));
  expect(() => parseRequest({ ...mp4, scene: { path } })).toThrow("scene.path");
});

it("reopens selected scenes even after multiple orbit turns", () => {
  const { scene } = parseRequest({ ...png, scene: { camera, selectAppellation: "chablis-grand-cru" } });
  const restored = readScene(sceneQuery(scene, { ...camera, bearing: 730 }));
  expect(restored.item).toEqual({ kind: "climat", id: "chablis-grand-cru" });
  expect(restored.camera.bearing).toBe(10);
});

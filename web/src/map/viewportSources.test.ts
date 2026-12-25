import { diff, type StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { FeatureCollection, Position } from "geojson";
import type { LayerSpecification, Map as MLMap } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REGIONS } from "../regions";
import type { BBox } from "../tree";
import { DEFAULT_LAYERS } from "./extraLayers";
import { compose, EMPTY_FC, EMPTY_PICK, satelliteStyle, type Overlays } from "./style";
import { bindViewportSources, DATA_EXTENTS, deferLayers, fetchAVA, sourcesNear, VIEWPORT_SOURCES, type LoadedSources } from "./viewportSources";

const files = import.meta.glob<string>(["../../public/data/*.geojson", "../../../content/us-avas.geojson"], { query: "?raw", import: "default" });
const ORIGIN = "http://127.0.0.1:8090";
const ids = (view: BBox, zoom: number) => sourcesNear(view, zoom).map(s => s.id).sort();
const lazy = (id: string) => VIEWPORT_SOURCES.find(s => s.id === id)!;

function overlays(loadedSources?: LoadedSources): Overlays {
  return { config: REGIONS.burgundy, origin: ORIGIN, selected: null, terrain: false, regions: EMPTY_FC, analysis: "none",
    compare: [], profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC, loadedSources };
}

const FEW: LayerSpecification[] = [
  { id: "barossa-fill", type: "fill", source: "barossa-boundary", maxzoom: 11 },
  { id: "tasmania-fill", type: "fill", source: "tasmania-boundary" },
  { id: "tasmania-outline", type: "line", source: "tasmania-boundary", minzoom: 10, filter: ["!=", ["geometry-type"], "Point"] },
  { id: "rioja-outline", type: "line", source: "rioja-boundary", minzoom: 10 },
  { id: "adelaide-hills-geology", type: "fill", source: "adelaide-hills-geology", minzoom: 10, layout: { visibility: "none" } },
];

function fakeMap(view: BBox, zoom: number, drawn = deferLayers(FEW, new Map())) {
  const handlers = new Map<string, ((event: unknown) => void)[]>();
  const setData = new Map(VIEWPORT_SOURCES.map(s => [s.id, vi.fn()]));
  const sources: Record<string, { type: string; attribution?: string; [key: string]: unknown }> =
    Object.fromEntries(VIEWPORT_SOURCES.map(({ id }) => [id, { type: "geojson", attribution: id, setData: setData.get(id) }]));
  const camera = { view, zoom };
  const layers = structuredClone(drawn);
  const layer = (id: string) => layers.find(l => l.id === id)!;
  const on = (type: string, fn: (event: unknown) => void) => { handlers.set(type, [...handlers.get(type) ?? [], fn]); };
  const map = {
    on, once(type: string, fn: (event: unknown) => void) {
      const wrapped = (event: unknown) => { handlers.set(type, handlers.get(type)!.filter(h => h !== wrapped)); fn(event); };
      on(type, wrapped);
    },
    getStyle: () => ({ sources: { ...sources }, layers: [...layers] }),
    getSource: (id: string) => sources[id],
    removeSource: (id: string) => { delete sources[id]; },
    addSource: (id: string, source: (typeof sources)[string]) => { sources[id] = source; },
    getLayersOrder: () => layers.map(l => l.id),
    getLayer: layer,
    removeLayer: (id: string) => { layers.splice(layers.indexOf(layer(id)), 1); },
    addLayer: (added: LayerSpecification, before?: string) => { layers.splice(before ? layers.indexOf(layer(before)) : layers.length, 0, added); },
    setLayerZoomRange: (id: string, minzoom: number, maxzoom: number) => { Object.assign(layer(id), { minzoom, maxzoom }); },
    getLayoutProperty: (id: string, name: string) => (layer(id)?.layout as Record<string, unknown> | undefined)?.[name],
    getZoom: () => camera.zoom,
    getBounds: () => ({ getWest: () => camera.view[0], getSouth: () => camera.view[1], getEast: () => camera.view[2], getNorth: () => camera.view[3] }),
  } as unknown as MLMap;
  return { map, camera, layers, layer, sources, zooms: (id: string) => [layer(id).minzoom, layer(id).maxzoom], setData: (id: string) => setData.get(id)!,
    fire: (type: string, event = {}) => handlers.get(type)?.forEach(h => h(event)) };
}

/** Answers the question for the vector tiles of a large file. */
function tileHost(answer: () => object | Promise<object>) {
  const request = vi.fn(async (_url: string) => answer());
  vi.stubGlobal("fetch", request);
  return request;
}
const missing = () => ({ ok: false, status: 404 });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("files loaded by view", () => {
  it("records an extent that contains every coordinate of each file", async () => {
    const extents = Object.entries(DATA_EXTENTS).map(([url, box]) => [url, `../../public${url}`, box] as const);
    expect(extents.map(([url]) => url)).toEqual(expect.arrayContaining(VIEWPORT_SOURCES.filter(s => s.id !== "ava").map(s => s.url)));
    // The server adds this file to the AVAs of its own pipeline.
    for (const [id, path, box] of [...extents, ["ava", "../../../content/us-avas.geojson", lazy("ava").extent] as const]) {
      const visit = (c: Position | Position[] | Position[][] | Position[][][]): void => {
        if (typeof c[0] !== "number") { for (const child of c) visit(child as Position[]); return; }
        const [x, y] = c as Position;
        if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) throw new Error(`${id}: ${x},${y} outside ${box}`);
      };
      const { features } = JSON.parse(await files[path]()) as FeatureCollection;
      for (const { geometry } of features) if ("coordinates" in geometry) visit(geometry.coordinates);
    }
  });

  it("loads every overview boundary of a country in view and nothing abroad", () => {
    expect(ids([-10, 35.5, 4.5, 44], 5.5)).toEqual(expect.arrayContaining(["galicia-boundary", "priorat-boundary", "ribera-boundary", "rioja-boundary"]));
    // Eight Australian files, and the New Zealand names within half a screen of them.
    expect(ids([112, -44, 154, -28], 4).filter(id => id.endsWith("-boundary"))).toHaveLength(8 + 3);
    expect(ids([112, -44, 154, -28], 4)).toEqual(expect.arrayContaining(["new-zealand-boundary", "tasmania-boundary"]));
    expect(ids([112, -44, 154, -28], 4).every(id => lazy(id).extent[1] < 0)).toBe(true);
    expect(ids([-124, 38, -122, 46], 6)).toEqual(["ava"]);
    expect(ids([4.5, 46.9, 5.2, 47.3], 9.3)).toEqual([]);
  });

  it("follows layer zooms, one level and half a screen early", () => {
    const { box } = REGIONS.rioja;
    expect(ids(box, 9)).not.toContain("rioja-municipal-boundary");
    expect(ids(box, 10)).toContain("rioja-municipal-boundary");
    expect(ids([-1.6, 42, -1, 42.6], 9)).toContain("rioja-boundary");
    expect(ids(REGIONS.bordeaux.box, 5.5)).not.toContain("bordeaux-appellations");
    expect(ids(REGIONS.bordeaux.box, 6)).toContain("bordeaux-appellations");
  });
});

describe("style rebuilds", () => {
  it("draws the layers of requested files only", () => {
    const own = (style: StyleSpecification) => new Map(style.layers.filter(l => "source" in l && lazy(l.source as string)).map(l => [l.id, l.minzoom ?? 0]));
    const plain = own(compose(satelliteStyle(), "satellite", overlays()));
    const style = own(compose(satelliteStyle(), "satellite", overlays(new Map([["rioja-boundary", "x"]]))));
    expect(plain.size).toBeGreaterThan(300);
    for (const [id, minzoom] of style) expect(minzoom, id).toBe(id.startsWith("rioja-boundary") ? plain.get(id) : 24);
  });

  it("starts empty and keeps a requested file through a rebuild without refetching", async () => {
    tileHost(missing);
    const loaded: LoadedSources = new Map();
    const first = compose(satelliteStyle(), "satellite", overlays(loaded));
    for (const { id } of VIEWPORT_SOURCES) expect(first.sources[id], id).toMatchObject({ type: "geojson", data: EMPTY_FC });
    const { map, fire, setData, layers } = fakeMap(REGIONS.bordeaux.box, 9, first.layers);
    bindViewportSources(map, loaded, ORIGIN, vi.fn());
    fire("style.load");
    await vi.waitFor(() => expect(setData("bordeaux-appellations")).toHaveBeenCalledTimes(1));
    // The live style as MapLibre serializes it after setData(url).
    const url = setData("bordeaux-appellations").mock.calls[0][0] as string;
    const live = { ...first, layers, sources: { ...first.sources, "bordeaux-appellations": { ...first.sources["bordeaux-appellations"], data: url } } } as StyleSpecification;
    expect(diff(live, compose(satelliteStyle(), "satellite", overlays(loaded)))).toEqual([]);
  });
});

describe("bindViewportSources", () => {
  it("requests each file once, and again only after a failure", () => {
    const { map, fire, setData, zooms } = fakeMap(REGIONS.barossa.box, 9);
    expect(zooms("barossa-fill")).toEqual([24, 11]); // drawn at no zoom
    bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    fire("style.load"); fire("move"); fire("moveend");
    expect([zooms("barossa-fill"), zooms("rioja-outline")]).toEqual([[0, 11], [24, 24]]);
    expect(setData("barossa-boundary")).toHaveBeenCalledExactlyOnceWith("ignretry://127.0.0.1:8090/data/barossa.geojson");
    expect(setData("rioja-boundary")).not.toHaveBeenCalled();
    fire("error", { sourceId: "barossa-boundary" });
    fire("moveend");
    expect(setData("barossa-boundary")).toHaveBeenCalledTimes(2);
  });

  it("loads the destination of a flight at once and ignores regions under the arc", () => {
    const { map, camera, fire, setData, layer } = fakeMap([4.5, 46.9, 5.2, 47.3], 9.3);
    const shown: unknown[] = []; // the zoom each onShow finds on a layer of the file
    const { flyingTo } = bindViewportSources(map, new Map(), ORIGIN, vi.fn(), () => shown.push(layer("barossa-fill").minzoom));
    flyingTo(REGIONS.barossa.box, 10);
    expect(setData("barossa-boundary")).toHaveBeenCalledTimes(1);
    expect(shown).toContain(0);
    camera.view = [-20, -45, 160, 50]; camera.zoom = 3;
    fire("move");
    expect(setData("rioja-boundary")).not.toHaveBeenCalled();
    camera.view = REGIONS.barossa.box; camera.zoom = 10;
    fire("moveend");
    camera.view = REGIONS.rioja.box;
    fire("move");
    expect(setData("rioja-boundary")).toHaveBeenCalledTimes(1);
  });

  it("asks for AVA data only near the US and leaves the request to its owner", () => {
    const loadAVA = vi.fn();
    const { map, camera, fire, setData } = fakeMap(REGIONS.burgundy.box, 8);
    bindViewportSources(map, new Map(), ORIGIN, loadAVA);
    fire("style.load");
    expect(loadAVA).not.toHaveBeenCalled();
    camera.view = REGIONS.napa.box;
    fire("moveend");
    expect(loadAVA).toHaveBeenCalledTimes(1);
    expect(setData("ava")).not.toHaveBeenCalled();
  });
});

describe("large files as vector tiles", () => {
  const island = REGIONS.tasmania.box;
  const tileJSON = { tiles: ["https://elsewhere.test/x"], minzoom: 3, maxzoom: 14, bounds: [143.81, -43.75, 148.51, -39.19] };
  const found = () => ({ ok: true, json: async () => tileJSON });

  it("shows the tiles in place of the file, with the layers as they were", async () => {
    const request = tileHost(found), loaded: LoadedSources = new Map();
    const { map, fire, setData, sources, layers, layer, zooms } = fakeMap(island, 8);
    const order = layers.map(l => l.id);
    bindViewportSources(map, loaded, ORIGIN, vi.fn());
    fire("style.load"); fire("moveend");
    await vi.waitFor(() => expect(sources["tasmania-boundary"].type).toBe("vector"));
    expect(request.mock.calls).toEqual([["/tiles/tasmania/tile.json"]]);
    expect(sources["tasmania-boundary"]).toMatchObject({ tiles: ["/tiles/tasmania/{z}/{x}/{y}.mvt"], minzoom: 3, maxzoom: 14, attribution: "tasmania-boundary" });
    expect(layers.map(l => l.id)).toEqual(order);
    expect(layer("tasmania-fill")).toMatchObject({ "source-layer": "areas" });
    expect(layer("tasmania-outline")).toMatchObject({ "source-layer": "outlines", filter: ["!=", ["geometry-type"], "Point"] });
    expect([zooms("tasmania-fill"), zooms("tasmania-outline")]).toEqual([[0, 24], [10, 24]]);
    expect(setData("tasmania-boundary")).not.toHaveBeenCalled();
    fire("error", { sourceId: "tasmania-boundary" }); fire("moveend"); // one lost tile
    expect(request).toHaveBeenCalledTimes(1);
    // A rebuilt style repeats the tiles.
    const next = compose(satelliteStyle(), "satellite", overlays(loaded));
    expect(next.sources["tasmania-boundary"]).toMatchObject({ type: "vector", tiles: ["ignretry://127.0.0.1:8090/tiles/tasmania/{z}/{x}/{y}.mvt"] });
    expect(next.layers.filter(l => "source" in l && l.source === "tasmania-boundary" && !("source-layer" in l))).toEqual([]);
  });

  it.each([
    ["the archive is not uploaded", missing],
    ["the tile host is down", () => { throw new TypeError("Failed to fetch"); }],
    ["a page comes back instead of JSON", () => ({ ok: true, json: async () => JSON.parse("<") })],
  ])("loads the file when %s", async (_, answer) => {
    const request = tileHost(answer), { map, fire, setData, sources } = fakeMap(island, 8);
    bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    fire("style.load");
    await vi.waitFor(() => expect(setData("tasmania-boundary")).toHaveBeenCalledExactlyOnceWith("ignretry://127.0.0.1:8090/data/tasmania.geojson"));
    fire("moveend");
    expect(request).toHaveBeenCalledTimes(1);
    expect(sources["tasmania-boundary"].type).toBe("geojson");
  });

  it("asks again when the style is replaced before the answer", async () => {
    let answer!: (response: object) => void;
    const request = tileHost(() => new Promise<object>(resolve => { answer = resolve; }));
    const { map, fire, sources } = fakeMap(island, 8), { "tasmania-boundary": before } = sources;
    bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    fire("style.load");
    delete sources["tasmania-boundary"];
    answer(found());
    await new Promise(resolve => setTimeout(resolve));
    sources["tasmania-boundary"] = before;
    fire("style.load");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("waits with the rock map until the soil layer is on", async () => {
    tileHost(missing);
    const { map, fire, setData, layer } = fakeMap(REGIONS["adelaide-hills"].box, 11);
    const { update } = bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    fire("style.load");
    await vi.waitFor(() => expect(setData("adelaide-hills-boundary")).toHaveBeenCalled());
    expect(setData("adelaide-hills-geology")).not.toHaveBeenCalled();
    layer("adelaide-hills-geology").layout = { visibility: "visible" };
    update();
    await vi.waitFor(() => expect(setData("adelaide-hills-geology")).toHaveBeenCalledTimes(1));
  });
});

describe("fetchAVA", () => {
  it("turns one download into a reusable object URL", async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response('{"type":"FeatureCollection","features":[]}'));
    vi.stubGlobal("fetch", fetchMock);
    const url = await fetchAVA(ORIGIN, new AbortController().signal);
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual([`${ORIGIN}/api/avas/geojson`]);
    expect(url).toMatch(/^blob:/);
    URL.revokeObjectURL(url);
  });
});

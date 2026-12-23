import { diff, type StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { FeatureCollection, Position } from "geojson";
import type { Map as MLMap } from "maplibre-gl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { REGIONS } from "../regions";
import type { BBox } from "../tree";
import { DEFAULT_LAYERS } from "./extraLayers";
import { compose, EMPTY_FC, EMPTY_PICK, satelliteStyle, type Overlays } from "./style";
import { bindViewportSources, DATA_EXTENTS, fetchAVA, sourcesNear, VIEWPORT_SOURCES, type LoadedSources } from "./viewportSources";

const files = import.meta.glob<string>("../../public/data/*.geojson", { query: "?raw", import: "default" });
const ORIGIN = "http://127.0.0.1:8090";
const ids = (view: BBox, zoom: number) => sourcesNear(view, zoom).map(s => s.id).sort();
const lazy = (id: string) => VIEWPORT_SOURCES.find(s => s.id === id)!;

function overlays(loadedSources?: LoadedSources): Overlays {
  return { config: REGIONS.burgundy, origin: ORIGIN, selected: null, terrain: false, regions: EMPTY_FC, analysis: "none",
    compare: [], profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC, loadedSources };
}

function fakeMap(view: BBox, zoom: number) {
  const handlers = new Map<string, ((event: unknown) => void)[]>();
  const sources = new Map(VIEWPORT_SOURCES.map(s => [s.id, { setData: vi.fn() }]));
  const camera = { view, zoom };
  const on = (type: string, fn: (event: unknown) => void) => { handlers.set(type, [...handlers.get(type) ?? [], fn]); };
  const map = {
    on, once(type: string, fn: (event: unknown) => void) {
      const wrapped = (event: unknown) => { handlers.set(type, handlers.get(type)!.filter(h => h !== wrapped)); fn(event); };
      on(type, wrapped);
    },
    getSource: (id: string) => sources.get(id),
    getZoom: () => camera.zoom,
    getBounds: () => ({ getWest: () => camera.view[0], getSouth: () => camera.view[1], getEast: () => camera.view[2], getNorth: () => camera.view[3] }),
  } as unknown as MLMap;
  return { map, camera, setData: (id: string) => sources.get(id)!.setData, fire: (type: string, event = {}) => handlers.get(type)?.forEach(h => h(event)) };
}

describe("files loaded by view", () => {
  it("records an extent that contains every coordinate of each file", async () => {
    for (const { url, id } of VIEWPORT_SOURCES.filter(s => s.id !== "ava")) {
      const box = DATA_EXTENTS[url];
      expect(box, id).toBeDefined();
      const visit = (c: Position | Position[] | Position[][] | Position[][][]): void => {
        if (typeof c[0] !== "number") { for (const child of c) visit(child as Position[]); return; }
        const [x, y] = c as Position;
        if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) throw new Error(`${id}: ${x},${y} outside ${box}`);
      };
      const { features } = JSON.parse(await files[`../../public${url}`]()) as FeatureCollection;
      for (const { geometry } of features) if ("coordinates" in geometry) visit(geometry.coordinates);
    }
  });

  it("loads every overview boundary of a country in view and nothing abroad", () => {
    expect(ids([-10, 35.5, 4.5, 44], 5.5)).toEqual(expect.arrayContaining(["galicia-boundary", "galicia-subzones", "priorat-boundary", "ribera-boundary", "rioja-boundary"]));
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
    expect(ids([6.6, 35.4, 18.6, 47.2], 5)).toContain("italy-context");
    expect(ids(REGIONS.barolo.box, 11)).not.toContain("italy-context");
    expect(ids([-1.6, 42, -1, 42.6], 9)).toContain("rioja-boundary");
    expect(ids(REGIONS.bordeaux.box, 5.5)).not.toContain("bordeaux-appellations");
    expect(ids(REGIONS.bordeaux.box, 6)).toContain("bordeaux-appellations");
  });
});

describe("style rebuilds", () => {
  it("starts empty and keeps a requested file through a rebuild without refetching", () => {
    const first = compose(satelliteStyle(), "satellite", overlays());
    for (const { id } of VIEWPORT_SOURCES) expect(first.sources[id], id).toMatchObject({ type: "geojson", data: EMPTY_FC });
    const { map, fire, setData } = fakeMap(REGIONS.bordeaux.box, 9);
    const loaded: LoadedSources = new Map();
    bindViewportSources(map, loaded, ORIGIN, vi.fn());
    fire("style.load");
    // The live style as MapLibre serializes it after setData(url).
    const url = setData("bordeaux-appellations").mock.calls[0][0] as string;
    const live = { ...first, sources: { ...first.sources, "bordeaux-appellations": { ...first.sources["bordeaux-appellations"], data: url } } } as StyleSpecification;
    expect(diff(live, compose(satelliteStyle(), "satellite", overlays(loaded)))).toEqual([]);
  });
});

describe("bindViewportSources", () => {
  it("requests each file once, and again only after a failure", () => {
    const { map, fire, setData } = fakeMap(REGIONS.barossa.box, 9);
    bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    fire("style.load"); fire("move"); fire("moveend");
    expect(setData("barossa-boundary")).toHaveBeenCalledExactlyOnceWith("ignretry://127.0.0.1:8090/data/barossa.geojson");
    expect(setData("rioja-boundary")).not.toHaveBeenCalled();
    fire("error", { sourceId: "barossa-boundary" });
    fire("moveend");
    expect(setData("barossa-boundary")).toHaveBeenCalledTimes(2);
  });

  it("loads the destination of a flight at once and ignores regions under the arc", () => {
    const { map, camera, fire, setData } = fakeMap([4.5, 46.9, 5.2, 47.3], 9.3);
    const { flyingTo } = bindViewportSources(map, new Map(), ORIGIN, vi.fn());
    flyingTo(REGIONS.barossa.box, 10);
    expect(setData("barossa-boundary")).toHaveBeenCalledTimes(1);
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

describe("fetchAVA", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it("turns one download into a reusable object URL", async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response('{"type":"FeatureCollection","features":[]}'));
    vi.stubGlobal("fetch", fetchMock);
    const url = await fetchAVA(ORIGIN, new AbortController().signal);
    expect(fetchMock.mock.calls.map(([u]) => u)).toEqual([`${ORIGIN}/api/avas/geojson`]);
    expect(url).toMatch(/^blob:/);
    URL.revokeObjectURL(url);
  });
});

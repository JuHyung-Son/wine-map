import { GeoJSONSource, MercatorCoordinate, Style, type Map as MLMap, type OverscaledTileID } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { REGIONS } from "../regions";
import type { BBox } from "../tree";
import { canDraw, reaches, skipIdleSources } from "./idleSources";

type Manager = Parameters<typeof canDraw>[0];
const FEATURE = { type: "Feature", properties: {}, geometry: null };

/** The tile at a zoom that holds a point, in the world copy the point lies in. */
function tileAt(lng: number, lat: number, z: number): OverscaledTileID {
  const wrap = Math.floor((lng + 180) / 360), rad = lat * Math.PI / 180;
  const x = Math.floor((lng - wrap * 360 + 180) / 360 * 2 ** z), y = Math.floor((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * 2 ** z);
  const tile = (z: number, x: number, y: number): OverscaledTileID =>
    ({ canonical: { z, x, y }, wrap, scaledTo: (to: number) => tile(to, x >> z - to, y >> z - to) }) as unknown as OverscaledTileID;
  return tile(z, x, y);
}
const center = ([w, s, e, n]: BBox): [number, number] => [(w + e) / 2, (s + n) / 2];

function manager(source: object, { tiles = 0, tilesLoaded = true } = {}) {
  return { used: true, getSource: () => source, getIds: () => Array(tiles).fill("tile"), areTilesLoaded: () => tilesLoaded } as unknown as Manager;
}
const geojson = (id: string, features: unknown[], loaded = true) =>
  ({ id, type: "geojson", maxzoom: 18, loaded: () => loaded, _data: { geojson: { type: "FeatureCollection", features } } });
const HERE = [tileAt(4.955, 47.165, 13)]; // Burgundy

describe("canDraw", () => {
  it("leaves out empty collections and files of another country", () => {
    expect(canDraw(manager(geojson("pick", [])), HERE)).toBe(false);
    expect(canDraw(manager(geojson("pick", [FEATURE])), HERE)).toBe(true);
    expect(canDraw(manager(geojson("kamptal-boundary", [FEATURE])), HERE)).toBe(false);
    expect(canDraw(manager(geojson("kamptal-boundary", [FEATURE])), [...HERE, tileAt(...center(REGIONS.kamptal.box), 13)])).toBe(true);
    expect(canDraw(manager(geojson("cp-crus", [FEATURE])), HERE)).toBe(false);
    expect(canDraw(manager(geojson("ava-region-fills", [FEATURE])), HERE)).toBe(false);
  });

  it("never leaves out a source that may cover any place", () => {
    for (const type of ["raster", "raster-dem", "image"]) expect(canDraw(manager({ id: type, type }), HERE), type).toBe(true);
    expect(canDraw(manager({ ...geojson("wash", []), _data: { geojson: FEATURE } }), HERE)).toBe(true);
    expect(canDraw(manager({ ...geojson("anything", []), _data: { url: "/data/x.geojson" } }), HERE)).toBe(true);
    expect(canDraw(manager({ id: "openfreemap", type: "vector", maxzoom: 14 }), HERE)).toBe(true);
  });

  it("keeps an emptied source until its tiles have reloaded, or 3D would keep them on the ground", () => {
    const emptied = (loaded: boolean, tilesLoaded: boolean) => canDraw(manager(geojson("pick", [], loaded), { tiles: 4, tilesLoaded }), HERE);
    expect(emptied(false, true)).toBe(true); // the worker has not answered
    expect(emptied(true, false)).toBe(true); // the tiles are reloading
    expect(emptied(true, true)).toBe(false);
  });

  it("does not request tiles before new data is ready, and keeps the old ones meanwhile", () => {
    expect(canDraw(manager(geojson("pick", [FEATURE], false)), HERE)).toBe(false);
    expect(canDraw(manager(geojson("pick", [FEATURE], false), { tiles: 4 }), HERE)).toBe(true);
  });

  it("draws a file that loads again after a style rebuild from what the worker still has", () => {
    const again = manager({ ...geojson("kamptal-boundary", [], false), _data: { url: "/data/kamptal.geojson" } });
    expect(canDraw(again, [tileAt(...center(REGIONS.kamptal.box), 13)])).toBe(true);
    expect(canDraw(again, HERE)).toBe(false);
  });

  it("limits a file to the tiles around it before its data arrives", () => {
    const source: ReturnType<typeof geojson> & { hasTile?: ReturnType<typeof reaches> } = geojson("kamptal-boundary", [], false);
    canDraw(manager(source), HERE);
    expect(source.hasTile!(HERE[0])).toBe(false);
    expect(source.hasTile!(tileAt(...center(REGIONS.kamptal.box), 13))).toBe(true);
  });

  it("asks a vector source about tiles it has, not about deeper ones", () => {
    const hasTile = vi.fn(({ canonical }: OverscaledTileID) => canonical.z === 14);
    expect(canDraw(manager({ id: "climats", type: "vector", maxzoom: 14, hasTile }), [tileAt(4.955, 47.165, 17)])).toBe(true);
    expect(canDraw(manager({ id: "climats", type: "vector", maxzoom: 14, hasTile: () => false }), HERE)).toBe(false);
  });
});

describe("reaches", () => {
  it("knows New Zealand from both sides of the antimeridian", () => {
    const has = reaches(REGIONS["new-zealand"].box);
    expect(has(tileAt(177, -38, 8))).toBe(true);
    expect(has(tileAt(177 - 360, -38, 8))).toBe(true);
    expect(has(tileAt(-170, -38, 8))).toBe(false);
  });

  it("includes the tiles next door, whose lines reach in", () => {
    const at = (px: number, py: number): [number, number] => {
      const { lng, lat } = new MercatorCoordinate(px / 2 ** 14, py / 2 ** 14).toLngLat();
      return [lng, lat];
    };
    // A file that covers tile 8417/5710 but for a gap on every side.
    const ends = (gap: number) => {
      const has = reaches([...at(8417 + gap, 5711 - gap), ...at(8418 - gap, 5710 + gap)]);
      return [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([dx, dy]) => has(tileAt(...at(8417.5 + dx, 5710.5 + dy), 14)));
    };
    expect(ends(0.1)).toEqual([true, true, true, true]);
    expect(ends(0.4)).toEqual([false, false, false, false]);
  });
});

describe("skipIdleSources", () => {
  const terrain = {}, transform = {};
  function fakeMap() {
    let load = () => {};
    const style = (managers: Record<string, Manager>) => {
      const during: Record<string, boolean | undefined>[] = [];
      const prototype = { _updateSources(this: { tileManagers: Record<string, Manager> }, given: unknown) {
        expect(given).toBe(transform);
        during.push(Object.fromEntries(Object.entries(this.tileManagers).map(([id, m]) => [id, m.used])));
      } };
      return Object.assign(Object.create(prototype) as typeof prototype, { tileManagers: managers, during });
    };
    const map = { on: (_type: string, fn: () => void) => { load = fn; }, terrain, coveringTiles: vi.fn(() => HERE), style: style({}) };
    return { map: map as unknown as MLMap & { style: { during: unknown[]; _updateSources(transform: object): void } }, style, load: () => load() };
  }

  it("counts them as unused only while the tiles are updated, on every new style", () => {
    const { map, style, load } = fakeMap();
    skipIdleSources(map);
    for (let i = 0; i < 2; i++) {
      const managers = { empty: manager(geojson("empty", [])), full: manager(geojson("full", [FEATURE])), hidden: manager(geojson("hidden", [])) };
      managers.hidden.used = false;
      map.style = style(managers) as unknown as typeof map.style;
      load();
      const wrapped = map.style._updateSources;
      load(); // a style diff keeps the instance
      expect(map.style._updateSources).toBe(wrapped);
      map.style._updateSources(transform);
      expect(map.coveringTiles).toHaveBeenLastCalledWith({ tileSize: 512, maxzoom: 18, terrain });
      expect(map.style.during).toEqual([{ empty: false, full: true, hidden: false }]);
      expect(Object.values(managers).map(m => m.used)).toEqual([true, true, false]);
    }
  });

  it("restores them when the update fails", () => {
    const { map, style, load } = fakeMap(), empty = manager(geojson("empty", []));
    skipIdleSources(map);
    const next = style({ empty });
    Object.getPrototypeOf(next)._updateSources = () => { throw new Error("tile"); };
    map.style = next as unknown as typeof map.style;
    load();
    expect(() => map.style._updateSources(transform)).toThrow("tile");
    expect(empty.used).toBe(true);
  });

  it("finds the MapLibre internals it relies on", () => {
    expect(Style.prototype._updateSources).toBeTypeOf("function");
    const data = { type: "FeatureCollection" as const, features: [] };
    expect(new GeoJSONSource("x", { type: "geojson", data }, { getActor: () => ({}) } as never, null as never)._data).toEqual({ geojson: data });
  });
});

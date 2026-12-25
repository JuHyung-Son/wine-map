import type { Map as MLMap, LayerSpecification, SkySpecification } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { applySunlight, clearSunlight, SUN_HILLSHADE_ID } from "./sunlightLayer";
import { GEOLOGY_LAYERS } from "../regions";
import { atlasStyle, compose, EMPTY_FC, EMPTY_PICK, satelliteStyle, sky } from "./style";
import { DEFAULT_LAYERS } from "./extraLayers";

const noon = { on: true, date: "0621", minutes: 720 } as const;
function fixture(plan = false) {
  const layers = new Set(plan ? ["hillshade"] : []);
  const mock = {
    getSource: vi.fn((): { roundZoom: boolean } | undefined => ({ roundZoom: true })),
    getCenter: () => ({ lat: 47.2, lng: 4.95 }),
    getLayer: (id: string) => layers.has(id),
    addLayer: vi.fn((layer: LayerSpecification, _before: string) => layers.add(layer.id)),
    removeLayer: vi.fn((id: string) => layers.delete(id)),
    setLayoutProperty: vi.fn(),
    setPaintProperty: vi.fn((_id: string, _name: string, _value: unknown) => {}),
    getLight: vi.fn(() => ({})),
    setLight: vi.fn(),
    setSky: vi.fn((_: SkySpecification) => {}),
    triggerRepaint: vi.fn(),
  };
  return { map: mock as unknown as MLMap, mock };
}

describe("sun-direction relief", () => {
  it("keeps Atlas sunlight on global relief below water", () => {
    const { map, mock } = fixture(true);
    applySunlight(map, noon, "atlas");
    expect(mock.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({id: SUN_HILLSHADE_ID, source: "atlas-dem"}), "hillshade");
  });

  it("flattens relief and greys the sky under cloud, then restores both", () => {
    const { map, mock } = fixture();
    const relief = () => mock.setPaintProperty.mock.calls.findLast(call => call[1] === "hillshade-exaggeration")![2] as number;
    applySunlight(map, noon, "satellite");
    applySunlight(map, noon, "satellite", 0);
    const clear = relief();
    expect(mock.setSky).toHaveBeenLastCalledWith(sky("satellite"));
    applySunlight(map, noon, "satellite", 100);
    expect(relief()).toBeGreaterThan(0);
    expect(relief()).toBeLessThan(clear / 2);
    expect(mock.setSky.mock.lastCall![0]).not.toEqual(sky("satellite"));
    applySunlight(map, noon, "satellite", null);
    expect(relief()).toBe(clear);
    expect(mock.setSky).toHaveBeenLastCalledWith(sky("satellite"));
  });

  it("leaves the sky alone while the weather is unknown", () => {
    const { map, mock } = fixture();
    applySunlight(map, noon, "satellite");
    clearSunlight(map, "satellite");
    expect(mock.setSky).not.toHaveBeenCalled();
  });

  it.each(["atlas", "satellite"] as const)("adds once and updates paint in place on %s", base => {
    const { map, mock } = fixture(base === "atlas");
    applySunlight(map, noon, base);
    const [layer, before] = mock.addLayer.mock.calls[0];
    const style = compose(base === "atlas" ? atlasStyle() : satelliteStyle(), base, {
      origin: "", selected: null, terrain: true, regions: EMPTY_FC, analysis: "none", compare: [],
      profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
    });
    const ids = style.layers.map(l => l.id);
    expect(style.sources.hillshade).toEqual(style.sources.terrain);
    expect(ids).toContain(before);
    if (base === "atlas") {
      expect(before).toBe("hillshade");
      expect(ids.indexOf(before)).toBeLessThan(ids.indexOf("atlas-water"));
    } else {
      expect(before).toBe(GEOLOGY_LAYERS[0].id);
      expect(ids.indexOf(before)).toBeLessThan(ids.indexOf("aoc-fill"));
    }
    expect(layer).toMatchObject({
      id: SUN_HILLSHADE_ID, type: "hillshade", source: base === "atlas" ? "atlas-dem" : "hillshade",
      paint: {
        "hillshade-method": "standard",
        "hillshade-illumination-anchor": "map",
        "hillshade-illumination-direction": 180,
      },
    });
    expect(mock.setLight).toHaveBeenCalledWith({
      anchor: "map", position: [1.5, 90, expect.closeTo(23.75, 1)], intensity: 0.5,
    });
    applySunlight(map, { ...noon, minutes: 540 }, base);
    expect(mock.addLayer).toHaveBeenCalledTimes(1);
    expect(mock.setPaintProperty.mock.calls[1][2]).toBeGreaterThan(0.8);
    expect(mock.setPaintProperty).toHaveBeenCalledWith(SUN_HILLSHADE_ID, "hillshade-illumination-direction", expect.any(Number));
    expect(mock.triggerRepaint).toHaveBeenCalledTimes(2);
    if (base === "atlas") expect(mock.setLayoutProperty).toHaveBeenCalledWith("hillshade", "visibility", "none");
    clearSunlight(map, base);
    clearSunlight(map, base);
    expect(mock.removeLayer).toHaveBeenCalledExactlyOnceWith(SUN_HILLSHADE_ID);
    expect(mock.setLight).toHaveBeenLastCalledWith({ anchor: "viewport", position: [1.15, 210, 30], intensity: 0.5 });
    if (base === "atlas") expect(mock.setLayoutProperty).toHaveBeenLastCalledWith("hillshade", "visibility", "visible");
    else expect(mock.setLayoutProperty).not.toHaveBeenCalled();
  });

  const night = { ...noon, date: "1221", minutes: 360 } as const;

  it("dims winter nights and restores daylight on satellite", () => {
    const { map, mock } = fixture();
    applySunlight(map, night, "satellite");
    expect(mock.addLayer.mock.calls[0][0]).toMatchObject({paint: {"hillshade-exaggeration": 0}});
    expect(mock.getLayer("sunlight-twilight")).toBe(true);
    expect(mock.setLight).toHaveBeenLastCalledWith(expect.objectContaining({intensity: 0}));
    applySunlight(map, noon, "satellite");
    expect(mock.getLayer("sunlight-twilight")).toBe(false);
    expect(mock.setPaintProperty.mock.calls[1][2]).toBeGreaterThan(0.8);
    applySunlight(map, night, "satellite");
    expect(mock.setPaintProperty).toHaveBeenCalledWith(SUN_HILLSHADE_ID, "hillshade-exaggeration", 0);
    clearSunlight(map, "satellite");
    expect(mock.getLayer("sunlight-twilight")).toBe(false);
  });

  it("keeps Atlas bright with its ordinary relief at night, and swaps in the sun relief by day", () => {
    const { map, mock } = fixture(true);
    for (const [view, relief] of [[night, "visible"], [noon, "none"], [night, "visible"]] as const) {
      applySunlight(map, view, "atlas", 100);
      expect(mock.setLayoutProperty).toHaveBeenLastCalledWith("hillshade", "visibility", relief);
      expect(mock.getLayer("sunlight-twilight")).toBe(false);
    }
    expect(mock.setPaintProperty).toHaveBeenLastCalledWith(SUN_HILLSHADE_ID, "hillshade-exaggeration", 0);
    clearSunlight(map, "atlas");
    expect(mock.setLayoutProperty).toHaveBeenLastCalledWith("hillshade", "visibility", "visible");
  });

  it("leaves unloaded styles alone and restores each style's own light", () => {
    const { map, mock } = fixture();
    mock.getSource.mockReturnValueOnce(undefined);
    applySunlight(map, noon, "satellite");
    expect(mock.addLayer).not.toHaveBeenCalled();
    expect(mock.setLight).not.toHaveBeenCalled();
    const light = { anchor: "map", position: [1, 100, 40], intensity: 0.3 };
    mock.getLight.mockReturnValueOnce(light);
    applySunlight(map, noon, "satellite");
    applySunlight(map, { ...noon, on: false }, "satellite");
    expect(mock.setLight).toHaveBeenLastCalledWith(light);
    applySunlight(map, noon, "satellite");
    expect(mock.addLayer).toHaveBeenCalledTimes(2);
  });
});

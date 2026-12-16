import { describe, expect, it, vi } from "vitest";
import type { Map } from "maplibre-gl";
import { moveTourCamera } from "./tourCamera";

function move(zoom: number, range: number, width = 1440, heading = 127) {
  const easeTo = vi.fn();
  const map = {
    stop: vi.fn(),
    getCanvas: () => ({ clientHeight: 900, clientWidth: width }),
    getZoom: () => zoom,
    getBearing: () => 14,
    easeTo,
  };
  moveTourCamera(map as unknown as Map, { longitude: -8.4, latitude: 42, range, tilt: 45, heading });
  expect(easeTo).toHaveBeenCalledOnce();
  return easeTo.mock.calls[0][0];
}

describe("regional tour camera", () => {
  it("holds bearing when either end of the move is wide", () => {
    expect(move(7, 205209).bearing).toBe(14);
    expect(move(13, 205209).bearing).toBe(14);
    expect(move(7, 17170).bearing).toBe(14);
  });

  it("uses the LookAt heading up close and holds elevation in transit", () => {
    expect(move(13, 17170)).toMatchObject({ center: [-8.4, 42], bearing: 127, pitch: 45, freezeElevation: true });
  });

  it("keeps the coast in view on portrait screens without rotating the overview", () => {
    const original = move(7, 205209, 390, 14);
    const rotated = move(7, 205209, 390, 347);
    expect(rotated.bearing).toBe(14);
    expect(rotated.zoom).toBeLessThan(original.zoom);
    expect(rotated.center).toEqual(original.center);
  });

  it("fits the same ground span on a narrower phone and halves scale for twice the range", () => {
    const desktop = move(8, 72542, 1440, 14).zoom;
    expect(desktop - move(8, 145084, 1440, 14).zoom).toBeCloseTo(1);
    expect(desktop - move(8, 72542, 390, 14).zoom).toBeCloseTo(Math.log2(900 / 390));
  });
});

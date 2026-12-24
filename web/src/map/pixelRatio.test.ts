import { afterEach, expect, it, vi } from "vitest";
import { fullPixelRatio, mapPixelRatio } from "./pixelRatio";

afterEach(() => vi.unstubAllGlobals());

it.each([
  // screen, flat map, 3D on a desktop, 3D on a phone
  [undefined, 1, 1, 1],
  [1, 1, 1, 1],
  [2, 2, 1.5, 2],
  [3, 2, 1.5, 2],
])("caps a screen of ratio %s", (screen, flat, desktop3d, touch3d) => {
  vi.stubGlobal("devicePixelRatio", screen);
  for (const [touch, in3d] of [[false, desktop3d], [true, touch3d]]) {
    vi.stubGlobal("matchMedia", () => ({ matches: touch }));
    expect([fullPixelRatio(), mapPixelRatio(false), mapPixelRatio(true)]).toEqual([flat, flat, in3d]);
  }
});

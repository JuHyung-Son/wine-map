import { describe, expect, it } from "vitest";
import { showCoach } from "./Coach";

const ready = { requested: true, catalogReady: true, hasSelection: false, webglFallback: false };

describe("showCoach", () => {
  it("shows the first-visit tour when the map can render", () => {
    expect(showCoach(ready)).toBe(true);
  });

  it("holds the tour back while the WebGL fallback is shown", () => {
    expect(showCoach({ ...ready, webglFallback: true })).toBe(false);
  });

  it("does not open before the catalog is ready or when a place is selected", () => {
    expect(showCoach({ ...ready, catalogReady: false })).toBe(false);
    expect(showCoach({ ...ready, hasSelection: true })).toBe(false);
    expect(showCoach({ ...ready, requested: false })).toBe(false);
  });
});

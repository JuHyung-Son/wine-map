import { afterEach, describe, expect, it, vi } from "vitest";
import { webgl2Available } from "./webgl";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("webgl2Available", () => {
  it("returns true when a WebGL2 context can be created", () => {
    const getContext = vi.fn((type: string) => type === "webgl2" ? ({}) : null);
    vi.stubGlobal("document", { createElement: () => ({ getContext }) });
    expect(webgl2Available()).toBe(true);
    expect(getContext).toHaveBeenCalledWith("webgl2");
  });
  it("returns false when WebGL2 is missing or throws", () => {
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) });
    expect(webgl2Available()).toBe(false);
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => { throw new Error("WebGL2 is required to display this map"); } }) });
    expect(webgl2Available()).toBe(false);
  });
});

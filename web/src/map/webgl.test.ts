import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetWebgl2Probe, webgl2Available } from "./webgl";

beforeEach(() => resetWebgl2Probe());
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function stubCanvas(getContext: (type: string) => unknown) {
  const createElement = vi.fn(() => ({ getContext }));
  vi.stubGlobal("document", { createElement });
  return createElement;
}

describe("webgl2Available", () => {
  it("returns true when a WebGL2 context can be created", () => {
    const getContext = vi.fn((type: string) => type === "webgl2" ? ({ getExtension: () => null }) : null);
    stubCanvas(getContext);
    expect(webgl2Available()).toBe(true);
    expect(getContext).toHaveBeenCalledWith("webgl2");
  });
  it("returns false when WebGL2 is missing or throws", () => {
    stubCanvas(() => null);
    expect(webgl2Available()).toBe(false);
    resetWebgl2Probe();
    stubCanvas(() => { throw new Error("WebGL2 is required to display this map"); });
    expect(webgl2Available()).toBe(false);
  });
  it("probes only once per page and releases the probe context", () => {
    const loseContext = vi.fn();
    const getExtension = vi.fn((name: string) => name === "WEBGL_lose_context" ? { loseContext } : null);
    const getContext = vi.fn(() => ({ getExtension }));
    const createElement = stubCanvas(getContext);
    expect(webgl2Available()).toBe(true);
    expect(webgl2Available()).toBe(true);
    expect(createElement).toHaveBeenCalledTimes(1);
    expect(getContext).toHaveBeenCalledTimes(1);
    expect(getExtension).toHaveBeenCalledWith("WEBGL_lose_context");
    expect(loseContext).toHaveBeenCalledTimes(1);
  });
  it("still succeeds when the context cannot be released", () => {
    stubCanvas(() => ({ getExtension: () => { throw new Error("lost"); } }));
    expect(webgl2Available()).toBe(true);
  });
  it("caches a failed probe as well", () => {
    const createElement = stubCanvas(() => null);
    expect(webgl2Available()).toBe(false);
    expect(webgl2Available()).toBe(false);
    expect(createElement).toHaveBeenCalledTimes(1);
  });
});

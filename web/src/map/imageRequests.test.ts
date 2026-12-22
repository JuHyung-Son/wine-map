import { getMaxParallelImageRequests, setMaxParallelImageRequests } from "maplibre-gl";
import { afterEach, describe, expect, it } from "vitest";
import { maxParallelImageRequests } from "./imageRequests";

const initial = getMaxParallelImageRequests();
afterEach(() => setMaxParallelImageRequests(initial));

describe("maxParallelImageRequests", () => {
  it.each([["desktop", false, 32], ["mobile", true, 16]])("%s", (_, touch, expected) => {
    setMaxParallelImageRequests(maxParallelImageRequests(touch));
    expect(getMaxParallelImageRequests()).toBe(expected);
  });
});

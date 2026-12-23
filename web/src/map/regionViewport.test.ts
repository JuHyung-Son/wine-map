import { describe, expect, it } from "vitest";
import { REGION_LIST, type RegionId } from "../regions";
import { viewportRegion } from "./regionViewport";

describe("viewport region", () => {
  it("keeps every current region throughout its box, including shared edges", () => {
    for (const { id, box: [w,s,e,n] } of REGION_LIST.filter(r => !r.catchAll)) {
      for (const lng of [w,(w+e)/2,e]) for (const lat of [s,(s+n)/2,n]) {
        expect(viewportRegion(id, {lng,lat}, 7)).toBe(id);
      }
    }
  });

  it("does not pick a region at low zoom or across distant gaps", () => {
    expect(viewportRegion("burgundy",{lng:7.96,lat:44.61},6.99)).toBeUndefined();
    expect(viewportRegion("burgundy",{lng:0,lat:0},12)).toBeUndefined();
  });

  it.each<[RegionId,number,number]>([
    ["barolo",7.96,44.61], ["rioja",-2.55,42.46], ["napa",-122.23,38.4],
    ["barossa",139,-34.5], ["champagne",4,49],
  ])("detects %s from another region at zoom 7", (id,lng,lat) => {
    expect(viewportRegion("burgundy",{lng,lat},7)).toBe(id);
  });

  it("prefers the current overlap, then containment, then a nearby edge", () => {
    const shared = {lng:8.05,lat:44.67};
    expect(viewportRegion("barolo",shared,10)).toBe("barolo");
    expect(viewportRegion("barbaresco",shared,10)).toBe("barbaresco");
    expect(viewportRegion("barolo",{lng:8.081,lat:44.67},10)).toBe("barbaresco");
    expect(viewportRegion("burgundy",{lng:7.87,lat:44.61},10)).toBe("barolo");
    expect(viewportRegion("burgundy",{lng:7.80,lat:44.61},10)).toBeUndefined();
    // Inside the boxes of both Soave and Valpolicella.
    expect(viewportRegion("burgundy",{lng:11.25,lat:45.42},10)).toBe("soave");
    expect(viewportRegion("valpolicella",{lng:11.25,lat:45.42},10)).toBe("valpolicella");
    expect(viewportRegion("burgundy",{lng:143.7,lat:-41},10)).toBeUndefined();
  });
});

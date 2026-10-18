import { describe, expect, it } from "vitest";
import { CLIMAT_REGION, REGION_LIST, REGIONS, regionOf } from "./regions";

describe("regions", () => {
  it("maps each feature kind to at most one region", () => {
    const kinds = REGION_LIST.flatMap((r) => r.features);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(regionOf("chateau")).toBe("bordeaux");
    expect(regionOf("lieudit")).toBe("burgundy");
  });

  it("keeps config ids in sync with their keys", () => {
    for (const [k, r] of Object.entries(REGIONS)) expect(r.id).toBe(k);
    expect(REGIONS[CLIMAT_REGION].terrain.dem).toBe(true);
  });

  it("only offers terrain analysis where there is an elevation grid", () => {
    for (const r of REGION_LIST) if (r.terrain.analysis || r.terrain.profile) expect(r.terrain.dem).toBe(true);
  });
});

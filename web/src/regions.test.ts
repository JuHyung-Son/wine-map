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

it("keeps Rhône classifications and capabilities separate", () => {
  expect(regionOf("rh")).toBe("rhone");
  expect(REGIONS.rhone.areaLegend.items.map(([,label])=>label)).toContain("지명 빌라주");
  expect(REGIONS.rhone.areaLegend.items.map(([,label])=>label)).not.toContain("1er 크뤼");
  expect(REGIONS.rhone.terrain.dem).toBe(true);
});

it("gives every French region display-only IGN terrain over its camera box", () => {
  const ids = ["champagne", "alsace", "beaujolais", "loire", "jura", "languedoc", "roussillon", "provence", "sud-ouest", "savoie", "corse"] as const;
  for (const id of ids) {
    const r = REGIONS[id];
    expect(r.terrain).toEqual({ view3d: true, dem: true, analysis: false, profile: false });
    expect(r.elevation?.tiles).toBe(`/tiles/france-terrain/${id}/{z}/{x}/{y}.png`);
    expect(r.elevation?.attribution).toContain("RGE ALTI");
    const [w, s, e, n] = r.elevation!.bounds;
    const [bw, bs, be, bn] = r.box;
    expect(w <= bw && s <= bs && e >= be && n >= bn).toBe(true);
  }
});

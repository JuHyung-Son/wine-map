import { describe, expect, it } from "vitest";
import type { Entry } from "./api";
import { buildTree, neighbours, regionLabels } from "./tree";

function e(p: Partial<Entry> & Pick<Entry, "id" | "grade" | "kind">): Entry {
  return {
    name: p.id,
    official: p.id,
    app: p.id,
    village: "",
    region: "cote-nuits",
    communes: [],
    drawn: true,
    area_ha: 1,
    elev_min: 0,
    elev_mean: 0,
    elev_max: 0,
    slope_mean: 0,
    slope_p90: 0,
    aspect: -1,
    aspect_label: "",
    center: [4.9, 47],
    bbox: [0, 0, 0, 0],
    ...p,
  };
}

describe("buildTree", () => {
  const entries = [
    e({ id: "vosne-romanee", grade: "village", kind: "app", village: "Vosne-Romanée", center: [4.95, 47.16] }),
    e({ id: "gevrey-chambertin", grade: "village", kind: "app", village: "Gevrey-Chambertin", center: [4.96, 47.23] }),
    e({ id: "chambertin", name: "Chambertin", grade: "grand", kind: "app", village: "Gevrey-Chambertin" }),
    e({ id: "corton-les-bressandes", grade: "grand", kind: "denom", village: "Aloxe-Corton", region: "cote-beaune" }),
    e({ id: "g1", name: "Clos Saint-Jacques", grade: "premier", kind: "denom", village: "Gevrey-Chambertin" }),
    e({ id: "g1all", grade: "premier", kind: "aggregate", village: "Gevrey-Chambertin" }),
    e({ id: "bhcn", grade: "regional", kind: "denom", region: "cote-nuits" }),
    e({ id: "aligote", grade: "regional", kind: "app", region: "bourgogne", drawn: false }),
    e({ id: "chablis", grade: "village", kind: "app", village: "Chablis", region: "chablis", center: [3.8, 47.8] }),
  ];
  const tree = buildTree(entries, { "cote-nuits": "코트 드 뉘", chablis: "샤블리" });

  it("orders regions north to south and skips undrawn entries", () => {
    expect(tree.map((r) => r.id)).toEqual(["chablis", "cote-nuits"]);
    expect(tree[1].name).toBe("코트 드 뉘");
  });

  it("orders villages by latitude and groups grades", () => {
    const nuits = tree[1];
    expect(nuits.villages.map((v) => v.name)).toEqual(["Gevrey-Chambertin", "Vosne-Romanée"]);
    const gevrey = nuits.villages[0];
    expect(gevrey.grands.map((g) => g.id)).toEqual(["chambertin"]);
    expect(gevrey.premiers.map((p) => p.id)).toEqual(["g1"]);
    expect(gevrey.premierArea?.id).toBe("g1all");
    expect(nuits.regional.map((r) => r.id)).toEqual(["bhcn"]);
  });

  it("does not list grand cru sub-climats", () => {
    expect(tree.some((r) => r.id === "cote-beaune")).toBe(false);
  });
});

describe("regionLabels", () => {
  it("places one point per region at the centre of its appellations", () => {
    const fc = regionLabels(
      [
        e({ id: "a", grade: "village", kind: "app", region: "cote-nuits", bbox: [4.9, 47.1, 4.95, 47.2] }),
        e({ id: "b", grade: "grand", kind: "app", region: "cote-nuits", bbox: [4.95, 47.15, 5.0, 47.3] }),
        e({ id: "c", grade: "regional", kind: "denom", region: "cote-nuits", bbox: [0, 0, 10, 60] }),
        e({ id: "d", grade: "village", kind: "app", region: "bourgogne", bbox: [0, 0, 1, 1] }),
      ],
      { "cote-nuits": "코트 드 뉘" },
    );
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].properties).toEqual({ id: "cote-nuits", name: "코트 드 뉘" });
    expect(fc.features[0].geometry.coordinates[0]).toBeCloseTo(4.95);
    expect(fc.features[0].geometry.coordinates[1]).toBeCloseTo(47.2);
  });
});

describe("neighbours", () => {
  it("lists touching named climats nearest first, skipping self, parent, children and lower grades", () => {
    const rc = e({ id: "rc", grade: "grand", kind: "app", center: [4.96, 47.16], bbox: [4.958, 47.158, 4.962, 47.162] });
    const list = neighbours(rc, [
      rc,
      e({ id: "far", grade: "grand", kind: "app", center: [4.99, 47.2], bbox: [4.98, 47.19, 5.0, 47.21] }),
      e({ id: "tache", grade: "grand", kind: "app", center: [4.962, 47.155], bbox: [4.96, 47.152, 4.965, 47.158] }),
      e({ id: "romanee", grade: "grand", kind: "app", center: [4.957, 47.161], bbox: [4.956, 47.16, 4.958, 47.163] }),
      e({ id: "vil", grade: "village", kind: "app", center: [4.96, 47.16], bbox: [4.9, 47.1, 5.0, 47.2] }),
      e({ id: "all", grade: "premier", kind: "aggregate", center: [4.96, 47.16], bbox: [4.9, 47.1, 5.0, 47.2] }),
      e({ id: "kid", grade: "grand", kind: "denom", parent: "rc", center: [4.96, 47.16], bbox: rc.bbox }),
    ]);
    expect(list.map((x) => x.id)).toEqual(["romanee", "tache"]);
  });
});

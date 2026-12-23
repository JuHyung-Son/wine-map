import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FeatureCollection, Point } from "geojson";
import { BUNDLED_FOCUS_UNITS, resolveFocus } from "../deeplink";
import { OriginPanel, OriginUnitPanel } from "../components/OriginUnitPanel";
import { geographicalBoundaries, regionBoundaries } from "../map/regionBoundaryLayers";
import { SOURCE_COLORS } from "../map/cartography";
import { MAX_BOUNDS } from "../map/style";
import { sourcesNear } from "../map/viewportSources";
import { NAMES_ONLY_NOTE, ORIGIN_CATALOG, originFrame, ORIGINS, unitFrame, WARD_DESCRIPTION } from "../origins";
import { geographyPick } from "../regions";
import { NEW_ZEALAND_REGIONS, SOUTH_AFRICA_REGIONS } from "./names-only";

const files = import.meta.glob<string>("../../public/data/*.geojson", { query: "?raw", import: "default" });
const read = async (name: string) => (JSON.parse(await files[`../../public/data/${name}.geojson`]()) as FeatureCollection<Point>).features;
const regions = [...Object.values(NEW_ZEALAND_REGIONS), ...Object.values(SOUTH_AFRICA_REGIONS)];
const holds = ([w, s, e, n]: readonly number[], [x, y]: readonly number[]) => w <= x && s <= y && e >= x && n >= y;
const count = async (names: string[]) => (await Promise.all(names.map(read))).flat().length;

describe("regions whose boundaries have no open licence", () => {
  it("ships name points only, never an official or administrative area", async () => {
    for (const r of regions) for (const name of [r.id, ...(r.geographicalBoundaries ? [`${r.id}-wards`] : [])]) {
      for (const { geometry, properties: p } of await read(name)) {
        expect(geometry.type, `${name} ${p!.name}`).toBe("Point");
        expect(p!.license).toBe("CC-BY-4.0");
        expect(holds(MAX_BOUNDS, geometry.coordinates), p!.name).toBe(true);
        expect(holds(r.elevation!.bounds, geometry.coordinates), p!.name).toBe(true);
        if (p!.color) expect(SOURCE_COLORS[p!.color], p!.name).toBeDefined();
        // Origins in the far north and east of South Africa are outside the Cape view.
        if (r.id !== "south-africa") expect(holds(r.box, geometry.coordinates), p!.name).toBe(true);
      }
      expect(r.municipalBoundary).toBeUndefined();
    }
  });

  it("lists all 19 GIs and the whole Wine of Origin scheme, and names on the map those with a place", async () => {
    const nz = ORIGIN_CATALOG.origins.filter(o => o.country === "NZ"), za = ORIGIN_CATALOG.origins.filter(o => o.country === "ZA");
    const wards = ORIGIN_CATALOG.units.filter(u => u.kind === "Ward");
    expect([nz.length, za.length, wards.length]).toEqual([19, 49, 101]);
    expect(await count(Object.keys(NEW_ZEALAND_REGIONS))).toBe(19);
    expect(await count(Object.keys(SOUTH_AFRICA_REGIONS))).toBe(za.filter(o => o.place).length);
    expect(await count(Object.keys(SOUTH_AFRICA_REGIONS).map(id => `${id}-wards`))).toBe(wards.filter(u => u.place).length);
  });

  it("never puts two names on one point, where one would always hide the other", async () => {
    const points = (await Promise.all(regions.flatMap(r => [r.id, ...(r.geographicalBoundaries ? [`${r.id}-wards`] : [])]).map(read))).flat();
    const at = points.map(f => f.geometry.coordinates.join());
    expect(at.filter((c, i) => at.indexOf(c) !== i)).toEqual([]);
  });

  it("loads New Zealand from either side of the antimeridian", () => {
    for (const view of [[177.7, -40, 181.6, -37], [-181.65, -40, -177.7, -37]] as const) {
      expect(sourcesNear([...view], 7).map(s => s.id)).toContain("new-zealand-boundary");
    }
    expect(sourcesNear([-124, 38, -122, 46], 6).map(s => s.id)).not.toContain("new-zealand-boundary");
  });

  it("shows the names of a catch-all before zooming in, and of the others with the rest of the map", () => {
    const { layers } = regionBoundaries(regions, true);
    const zoom = (id: string) => layers.find(l => l.id === `${id}-boundary-label`)!.minzoom;
    expect([zoom("new-zealand"), zoom("south-africa"), zoom("marlborough"), zoom("stellenbosch")]).toEqual([4, 4, 7, 7]);
    expect(geographicalBoundaries(regions, true).layers.find(l => l.id === "stellenbosch-wards-geography-label")!.minzoom).toBe(10);
  });

  it("keeps no highlight for a name, which has no outline", () => {
    expect(geographyPick("origin", "nz-marlborough")).toEqual([]);
    expect(geographyPick("origin-unit", "za-stellenbosch-bottelary")).toEqual([]);
    expect(geographyPick("origin", "douro")).toEqual(["douro"]);
  });

  it("frames a name, then its origin, and opens links to both", () => {
    expect(holds(originFrame(ORIGINS["nz-marlborough"])!, [173.958, -41.512])).toBe(true);
    const unit = (id: string) => ORIGIN_CATALOG.units.find(u => u.id === id)!;
    expect(unit("za-stellenbosch-devon-valley").place).toBeUndefined();
    expect(unitFrame(unit("za-stellenbosch-devon-valley"))).toEqual(originFrame(ORIGINS["za-stellenbosch"]));
    expect(unitFrame(unit("za-western-cape-nieuwoudtville"))).toBeNull();
    expect(originFrame(ORIGINS["za-coastal-region"])).toBeNull();
    expect(resolveFocus("stellenbosch", "stellenbosch", BUNDLED_FOCUS_UNITS)).toMatchObject({ status: "found", unit: { id: "za-stellenbosch" } });
    expect(resolveFocus("bannockburn", "central-otago", BUNDLED_FOCUS_UNITS)).toMatchObject({ status: "found", unit: { id: "nz-bannockburn" } });
  });

  it("says in every panel that the boundary is not drawn, and what contains the origin", () => {
    const noop = () => {};
    const shell = { wines: null, collapsed: false, onToggle: noop, onClose: noop };
    const origin = renderToStaticMarkup(createElement(OriginPanel, { ...shell, origin: ORIGINS["za-stellenbosch"], onPickUnit: noop }));
    expect(origin).toContain(NAMES_ONLY_NOTE);
    expect(origin).toContain("Western Cape › Coastal Region");
    expect(origin).toContain("<strong>District</strong>");
    const ward = ORIGIN_CATALOG.units.find(u => u.id === "za-stellenbosch-bottelary")!;
    const panel = renderToStaticMarkup(createElement(OriginUnitPanel, { ...shell, unit: ward, onOrigin: noop }));
    expect(panel).toContain(NAMES_ONLY_NOTE);
    expect(panel).toContain(WARD_DESCRIPTION);
    expect(panel).not.toContain(ORIGINS["za-stellenbosch"].geography.description);
    for (const r of regions) expect(r.areaLegend.note).toBe(NAMES_ONLY_NOTE);
  });
});

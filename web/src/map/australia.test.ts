import { expect, it } from "vitest";
import barossa from "../../public/data/barossa-subregions.geojson?raw";
import hills from "../../public/data/adelaide-hills-subregions.geojson?raw";
import hunter from "../../public/data/hunter-subregions.geojson?raw";
import geology from "../../public/data/adelaide-hills-geology.geojson?raw";
import { ORIGIN_CATALOG } from "../origins";
import { REGIONS } from "../regions";
import { visibleLegendRows } from "./legend";
import { MAX_BOUNDS } from "./style";

it.each([
  ["barossa", barossa, ["Region", "Region", "Subregion"]],
  ["adelaide-hills", hills, ["Subregion", "Subregion"]],
  ["hunter", hunter, ["Subregion", "Subregion", "Subregion"]],
] as const)("maps the registered %s units, labels and colours inside the camera and DEM bounds", (id, raw, kinds) => {
  const region = REGIONS[id];
  const box = region.originClassification!.boundary!.bbox!;
  for (const [west,south,east,north] of [MAX_BOUNDS, region.box, region.elevation!.bounds, region.planBackground!.bounds]) {
    expect(west).toBeLessThanOrEqual(box[0]);
    expect(south).toBeLessThanOrEqual(box[1]);
    expect(east).toBeGreaterThanOrEqual(box[2]);
    expect(north).toBeGreaterThanOrEqual(box[3]);
  }
  expect(region.elevation!.tiles).toBe(`/tiles/${id}-terrain/{z}/{x}/{y}.png`);
  const features = JSON.parse(raw).features as {
    geometry: {type:string}; properties: {id:string; name:string; color:string; kind:string; bbox:number[]};
  }[];
  const units = features.filter(f=>f.geometry.type==="Polygon").map(f=>f.properties);
  expect(units.map(u=>u.kind)).toEqual(kinds);
  expect(features.filter(f=>f.geometry.type==="Point").map(f=>f.properties)).toEqual(units);
  expect(ORIGIN_CATALOG.units.filter(u=>u.origin_id===id).map(u=>[u.id,u.name,u.kind,u.boundary?.bbox]))
    .toEqual(units.map(u=>[u.id,u.name,u.kind,u.bbox]));
  const layer = region.geographicalBoundaries!.id + "-geography-fill";
  const rows = visibleLegendRows({layers:[layer],avaRegions:[]},"plan",{});
  expect(rows[0].items).toEqual(units.map(u=>[u.color,u.name]));
});

it("uses only the SARIG legend for Adelaide Hills surface geology", () => {
  const layer = REGIONS["adelaide-hills"].geology!;
  const data = JSON.parse(geology);
  expect(data.license).toBe("https://creativecommons.org/licenses/by/4.0/");
  expect(data.source).toBe("https://sarigdata.pir.sa.gov.au/geoserver/wfs");
  expect(layer.attribution).toContain("SARIG");
  const groups = data.features.map((f:{properties:{group:string}})=>f.properties.group);
  expect(new Set(groups)).toEqual(new Set(layer.legend.items.map(([,label])=>label)));
  const rows = visibleLegendRows({layers:[layer.id],avaRegions:[]},"satellite",{});
  expect(rows).toEqual([layer.legend]);
});

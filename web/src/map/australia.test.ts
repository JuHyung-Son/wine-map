import { SOURCE_COLORS } from "./cartography";
import { expect, it } from "vitest";
import barossa from "../../public/data/barossa-subregions.geojson?raw";
import hills from "../../public/data/adelaide-hills-subregions.geojson?raw";
import hunter from "../../public/data/hunter-subregions.geojson?raw";
import geology from "../../public/data/adelaide-hills-geology.geojson?raw";
import valeGeology from "../../public/data/mclaren-vale-geology.geojson?raw";
import vale from "../../public/data/mclaren-vale.geojson?raw";
import river from "../../public/data/margaret-river.geojson?raw";
import yarra from "../../public/data/yarra-valley.geojson?raw";
import tasmania from "../../public/data/tasmania.geojson?raw";
import { ORIGIN_CATALOG } from "../origins";
import { REGIONS } from "../regions";
import { visibleLegendRows } from "./legend";
import { MAX_BOUNDS } from "./style";

it.each([
  ["barossa", barossa, ["Region", "Region", "Subregion"]],
  ["adelaide-hills", hills, ["Subregion", "Subregion"]],
  ["hunter", hunter, ["Subregion", "Subregion", "Subregion"]],
  ["mclaren-vale", vale, []],
  ["margaret-river", river, []],
  ["yarra-valley", yarra, []],
  ["tasmania", tasmania, []],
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
  if (!kinds.length) {
    expect(region.geographicalBoundaries).toBeUndefined();
    expect(ORIGIN_CATALOG.units.filter(u => u.origin_id === id)).toEqual([]);
    expect(region.originClassification!.units_status).toBe("none_registered");
    expect(features).toHaveLength(1);
    expect(features[0]).toMatchObject({geometry:{type:id === "tasmania" ? "MultiPolygon" : "Polygon"}, properties:{
      id, kind:"Region", bbox:box, name:region.originClassification!.name, label:"", license:"CC BY 4.0",
    }});
    return;
  }
  const units = features.filter(f=>f.geometry.type==="Polygon").map(f=>f.properties);
  expect(units.map(u=>u.kind)).toEqual(kinds);
  expect(features.filter(f=>f.geometry.type==="Point").map(f=>f.properties)).toEqual(units);
  expect(ORIGIN_CATALOG.units.filter(u=>u.origin_id===id).map(u=>[u.id,u.name,u.kind,u.boundary?.bbox]))
    .toEqual(units.map(u=>[u.id,u.name,u.kind,u.bbox]));
  const layer = region.geographicalBoundaries!.id + "-geography-fill";
  const rows = visibleLegendRows({layers:[layer],avaRegions:[]},"plan",{});
  expect(rows[0].items).toEqual(units.map(u=>[SOURCE_COLORS[u.color],u.name]));
});

it.each([
  ["adelaide-hills", geology],
  ["mclaren-vale", valeGeology],
] as const)("uses only the SARIG legend for %s surface geology", (id, raw) => {
  const layer = REGIONS[id].geology!;
  expect(layer.url).toBe(`/data/${id}-geology.geojson`);
  const data = JSON.parse(raw);
  expect(data.license).toBe("https://creativecommons.org/licenses/by/4.0/");
  expect(data.source).toBe("https://sarigdata.pir.sa.gov.au/geoserver/wfs");
  expect(layer.attribution).toContain("SARIG");
  const groups = data.features.map((f:{properties:{group:string}})=>f.properties.group);
  expect(new Set(groups)).toEqual(new Set(layer.legend.items.map(([,label])=>label)));
  const rows = visibleLegendRows({layers:[layer.id],avaRegions:[]},"satellite",{});
  expect(rows).toEqual([layer.legend]);
});

import { expect, it } from "vitest";
import baroloBoundary from "../../public/data/barolo-boundary.geojson?raw";
import barossaBoundary from "../../public/data/barossa.geojson?raw";
import adelaideHillsBoundary from "../../public/data/adelaide-hills.geojson?raw";
import hunterBoundary from "../../public/data/hunter.geojson?raw";
import mclarenBoundary from "../../public/data/mclaren-vale.geojson?raw";
import margaretBoundary from "../../public/data/margaret-river.geojson?raw";
import yarraBoundary from "../../public/data/yarra-valley.geojson?raw";
import tasmaniaBoundary from "../../public/data/tasmania.geojson?raw";
import greatSouthernBoundary from "../../public/data/great-southern.geojson?raw";
import { FRANCE_OVERVIEW_END } from "./franceLayers";
import { chooseMapHit, type HitQuery, type MapFeature } from "./pickHit";

const basinLayers = ["lr-basin-geography-fill"];

function feature(layer: string, properties: Record<string, unknown>): MapFeature {
  return { layer: { id: layer }, properties };
}

function hit(feats: MapFeature[], zoom = 12, extra: Partial<HitQuery> = {}) {
  const query: HitQuery = {
    geoLayers: basinLayers,
    municipalLayers: [],
    regionLayers: [],
    zoom,
    entryName: () => undefined,
    placeName: id => `name:${id}`,
    ...extra,
  };
  return chooseMapHit(feats, query);
}

const basin = feature("lr-basin-geography-fill", { id: "lr-basin", name: "Languedoc-Roussillon basin (renamed Sud de France)" });

function aoc(id: string, name: string, area: number, region = "languedoc") {
  return feature("france-fill", { id, name, area, region });
}

it("opens a Languedoc AOC inside the basin instead of the basin fill", () => {
  for (const [id, name] of [
    ["corbieres", "Corbières"],
    ["minervois", "Minervois"],
    ["saint-chinian", "Saint-Chinian"],
    ["picpoul-de-pinet", "Picpoul de Pinet"],
  ] as const) {
    expect(hit([basin, aoc("languedoc", "Languedoc", 8000), aoc(id, name, 40)]), id).toEqual({ kind: "fr", id, name });
  }
});

it("keeps the basin where the click is not on an AOC", () => {
  expect(hit([basin])).toEqual({ kind: "origin-unit", id: "lr-basin", name: "Languedoc-Roussillon basin (renamed Sud de France)" });
});

it("selects the French overview names and then AOC labels in the basin", () => {
  for (const region of ["languedoc", "roussillon"]) {
    const label = feature("france-overview-label", { region, name: region });
    expect(hit([label], FRANCE_OVERVIEW_END - 0.1)).toMatchObject({ kind: "region", id: region });
  }
  const label = feature("france-label", { id: "corbieres", name: "Corbières" });
  expect(hit([basin, label], FRANCE_OVERVIEW_END)).toMatchObject({ kind: "fr", id: "corbieres" });
});

it("selects the Languedoc region below the AOC zoom, including inside the basin", () => {
  expect(hit([basin, aoc("corbieres", "Corbières", 40)], FRANCE_OVERVIEW_END - 0.1)).toEqual({ kind: "region", id: "languedoc", name: "랑그도크" });
  expect(hit([basin, aoc("corbieres", "Corbières", 40)], FRANCE_OVERVIEW_END)).toMatchObject({ kind: "fr", id: "corbieres" });
});

it("selects an Alsace AOC with no basin underneath", () => {
  expect(hit([
    feature("france-fill", { id: "alsace-riesling", name: "Alsace Riesling", area: 12, region: "alsace" }),
  ], 11, { geoLayers: [] })).toEqual({ kind: "fr", id: "alsace-riesling", name: "Alsace Riesling" });
});

it("prefers the smaller France AOC, then a grand cru when the area matches", () => {
  expect(hit([
    feature("france-fill", { id: "alsace-zinnkoepfle", name: "Alsace Grand Cru Zinnkoepflé", area: 4, region: "alsace", grand_cru: true }),
    feature("france-fill", { id: "alsace", name: "Alsace", area: 4, region: "alsace", grand_cru: false }),
    feature("france-fill", { id: "alsace-wide", name: "Alsace wide", area: 20, region: "alsace" }),
  ], 12, { geoLayers: [] })).toMatchObject({ kind: "fr", id: "alsace-zinnkoepfle" });
});

it("keeps a Bordeaux appellation ahead of a France fill on the same point", () => {
  expect(hit([
    feature("bx-fill", { id: "margaux" }),
    aoc("something", "Something", 1, "sud-ouest"),
  ], 12, { geoLayers: [] })).toEqual({ kind: "bx", id: "margaux", name: "name:margaux" });
});

it("opens the more specific Bordeaux appellation and still hits an outline-only parent", () => {
  expect(hit([
    feature("bx-parent-hit", { id: "bx-bordeaux", s: 0 }),
    feature("bx-fill", { id: "bx-haut-medoc", s: 10 }),
    feature("bx-fill", { id: "bx-pauillac", s: 20 }),
  ], 12, { geoLayers: [] })).toEqual({ kind: "bx", id: "bx-pauillac", name: "name:bx-pauillac" });
  expect(hit([
    feature("bx-parent-hit", { id: "bx-bordeaux", s: 0 }),
  ], 8, { geoLayers: [] })).toEqual({ kind: "bx", id: "bx-bordeaux", name: "name:bx-bordeaux" });
});

it("opens a parent AVA from its label and a leaf from the fill underneath", () => {
  expect(hit([
    feature("ava-fill", { id: "leaf", name: "Alexander Valley", s: 10 }),
    feature("ava-fill", { id: "parent", name: "Northern Sonoma", s: 1 }),
    feature("ava-parent-label", { id: "parent", name: "Northern Sonoma" }),
  ], 9, { geoLayers: [] })).toEqual({ kind: "ava", id: "parent", name: "Northern Sonoma" });
  expect(hit([
    feature("ava-fill", { id: "leaf", name: "Alexander Valley", s: 10 }),
    feature("ava-fill", { id: "parent", name: "Northern Sonoma", s: 1 }),
  ], 9, { geoLayers: [] })).toEqual({ kind: "ava", id: "leaf", name: "Alexander Valley" });
  expect(hit([
    feature("ava-label", { id: "leaf", name: "Alexander Valley" }),
    feature("vineyard-dot", { id: "v1", name: "Clos" }),
  ], 10, { geoLayers: [] })).toMatchObject({ kind: "vineyard", id: "v1" });
});

it("still prefers a vineyard, then the basin fill, and an Italian unit with no France AOC", () => {
  const vineyard = feature("vineyard-fill", { id: "v1", name: "Clos" });
  expect(hit([basin, vineyard])).toMatchObject({ kind: "vineyard", id: "v1", name: "Clos" });
  expect(hit([
    feature("piemonte-mga-geography-fill", { id: "cannubi", name: "Cannubi" }),
  ], 13, { geoLayers: ["piemonte-mga-geography-fill", "piemonte-mga-geography-label"] })).toEqual({ kind: "origin-unit", id: "cannubi", name: "Cannubi" });
});

it("still prefers a Burgundy climat over the basin fill", () => {
  expect(hit([
    basin,
    feature("aoc-fill", { id: "chambertin" }),
  ], 14, { entryName: id => id === "chambertin" ? "Chambertin" : undefined })).toEqual({ kind: "climat", id: "chambertin", name: "Chambertin" });
});

it.each([
  ["barossa", barossaBoundary, "Barossa"],
  ["adelaide-hills", adelaideHillsBoundary, "Adelaide Hills"],
  ["hunter", hunterBoundary, "Hunter"],
  ["mclaren-vale", mclarenBoundary, "McLaren Vale"],
  ["margaret-river", margaretBoundary, "Margaret River"],
  ["yarra-valley", yarraBoundary, "Yarra Valley"],
  ["tasmania", tasmaniaBoundary, "Tasmania"],
  ["great-southern", greatSouthernBoundary, "Great Southern"],
  ["barolo", baroloBoundary, "Barolo DOCG"],
])("uses D_DO or falls back to name when hovering the %s boundary", (id, raw, name) => {
  const layer = `${id}-boundary-fill`;
  const area = feature(layer, JSON.parse(raw).features[0].properties);
  expect(hit([area], 8, { regionLayers: [layer] })).toEqual({ kind: "region", id, name });
});

it("opens the denomination by its label, but prefers a subzone inside the outline", () => {
  const props = { origin_id: "rias-baixas", name: "Rías Baixas" };
  const label = feature("galicia-boundary-label", props);
  const area = feature("galicia-boundary-fill", props);
  const unit = feature("galicia-subzones-geography-fill", {id: "rias-baixas-o-rosal", name: "O Rosal", origin_id: props.origin_id});
  const query = { regionLayers: [area.layer.id, label.layer.id], geoLayers: [unit.layer.id] };
  const parent = {kind: "origin", id: props.origin_id, name: props.name};
  expect(hit([area], 8, query)).toEqual(parent);
  expect(hit([unit, area], 8, query)).toEqual({kind: "origin-unit", id: "rias-baixas-o-rosal", name: "O Rosal"});
  expect(hit([unit, area, label], 8, query)).toEqual(parent);
});

it("opens a terroir card above a subzone, without covering a cellar marker", () => {
  const view = feature("galicia-terroir-view", {id:"galicia-parral", name:"Martín Códax · Parral"});
  const pin = feature("domaine-dot", {id:"galicia-bodegas-martin-codax", name:"Bodegas Martín Códax"});
  expect(hit([basin,view])).toMatchObject({kind:"terroir",id:"galicia-parral"});
  expect(hit([view,pin])).toMatchObject({kind:"producer",id:"galicia-bodegas-martin-codax"});
});

it("keeps visible subzone names clickable inside a river's wider hit area", () => {
  const river = feature("galicia-terroir-river-hit", {id:"galicia-mino", name:"Río Miño"});
  const label = feature("galicia-subzones-geography-label", {id:"ribeira-sacra-chantada", name:"Chantada"});
  const fill = feature("galicia-subzones-geography-fill", label.properties!);
  const geoLayers = [label.layer.id, fill.layer.id];
  expect(hit([river, label, fill], 8, {geoLayers})).toMatchObject({kind:"origin-unit",name:"Chantada"});
  expect(hit([river, fill], 8, {geoLayers})).toMatchObject({kind:"terroir",name:"Río Miño"});
});

it("opens a Vigna drawn inside a UGA, whichever layer comes first", () => {
  const uga = feature("alto-adige-uga-geography-fill", { id: "alto-adige-uga-gries", name: "Gries", origin_id: "alto-adige" });
  const vigna = feature("alto-adige-vigna-geography-fill", { id: "alto-adige-vigna-klosteranger", name: "Klosteranger", origin_id: "alto-adige" });
  const geoLayers = [uga.layer.id, vigna.layer.id];
  for (const layers of [geoLayers, geoLayers.toReversed()]) {
    expect(hit([vigna, uga], 14, { geoLayers: layers })).toEqual({ kind: "origin-unit", id: "alto-adige-vigna-klosteranger", name: "Klosteranger" });
    expect(hit([uga], 14, { geoLayers: layers })).toMatchObject({ id: "alto-adige-uga-gries" });
  }
});

it("opens a small origin drawn inside another origin's wide unit", () => {
  const unit = feature("italy-subzones-geography-fill", { id: "chianti-sottozona-colli-senesi", name: "Colli Senesi", origin_id: "chianti" });
  const zone = (id: string, name: string, region = "italy-wine") => feature(`${region}-boundary-fill`, { id, origin_id: id, name });
  const at = (...feats: MapFeature[]) => hit(feats, 12, { geoLayers: ["italy-subzones-geography-fill"], regionLayers: ["montalcino-boundary-fill", "italy-wine-boundary-fill"] });
  expect(at(unit, zone("chianti", "Chianti"), zone("brunello-di-montalcino", "Brunello di Montalcino", "montalcino")))
    .toEqual({ kind: "origin", id: "brunello-di-montalcino", name: "Brunello di Montalcino" });
  expect(at(unit, zone("chianti", "Chianti"), zone("toscana", "Toscana"))).toMatchObject({ kind: "origin-unit", id: "chianti-sottozona-colli-senesi" });
});

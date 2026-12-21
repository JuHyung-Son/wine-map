import { createExpression, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { expect, it } from "vitest";
import { REGION_LIST } from "../regions";
import { OUTLINE_ZOOM, PALETTE, TYPE } from "./cartography";
import { DEFAULT_LAYERS } from "./extraLayers";
import { atlasStyle, compose, EMPTY_FC, EMPTY_PICK, fillScale, satelliteStyle, usgsStyle, type Overlays } from "./style";

const overlays: Overlays = {
  origin: "http://127.0.0.1:8090", selected: null, terrain: true, franceAvailable: true,
  regions: EMPTY_FC, analysis: "none", compare: [], profile: EMPTY_FC, pick: EMPTY_PICK,
  layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
};

it.each(REGION_LIST)("builds a valid atlas for $id from its DEM without plan imagery", region => {
  // AVA coverage is populated at runtime from the catalog.
  const config = region.basemapProvider !== "usgs" ? region : {...region, elevation: {
    tiles: `/tiles/ava-terrain-${region.id}/{z}/{x}/{y}.png`, bounds: region.box, attribution: "USGS",
  }};
  const style = compose(region.basemapProvider ? usgsStyle("atlas") : atlasStyle(), "atlas", {...overlays, config});
  expect(validateStyleMin(style).map(e => e.message)).toEqual([]);
  expect(style.sources.hillshade).toMatchObject({type:"raster-dem", bounds:config.elevation!.bounds});
  expect(JSON.stringify(style.sources)).not.toMatch(/PLAN\.IGN|us-topo|es-plan|cat-plan|world-imagery/);
  expect(style.layers.slice(0,3)).toMatchObject([
    {type:"background", paint:{"background-color":"#f3ede2"}},
    {type:"color-relief", source:"hillshade", paint:{"color-relief-opacity":0.19}},
    {type:"hillshade", source:"hillshade", paint:{"hillshade-method":"multidirectional"}},
  ]);
  expect(style.sky?.["sky-color"]).toBe("#d6d1c5");
});

it.each(["atlas", "plan", "satellite"] as const)("pairs boundaries and harmonizes lettering on %s", base => {
  const sat = base === "satellite";
  const style = compose(sat ? satelliteStyle() : base === "atlas" ? atlasStyle() : {version:8,sources:{},layers:[]}, base, overlays);
  expect(style.sources.openfreemap).toMatchObject({type:"vector", url:"https://tiles.openfreemap.org/planet"});
  expect(style.layers.filter(l => l.type === "fill-extrusion").map(l => l.id)).toEqual(
    base === "atlas" ? ["forest-3d","buildings-3d"] : ["forest-3d","buildings-3d","bati-3d"]);
  // Only watercourses and user-drawn elevation profiles may draw lines in overview.
  expect(style.layers.filter(l => l.type === "line" && (l.minzoom ?? 0) < OUTLINE_ZOOM)
    .map(l => l.id).filter(id => !/^(river-line|profile-.+|.+-river(-hit)?)$/.test(id))).toEqual([]);
  const halo = sat ? PALETTE.charcoal : PALETTE.ivory;
  for (const id of ["aoc","bx","rh","france","barolo-boundary","piemonte-mga-geography","ava","cp-commune","priorat"]) {
    const i = style.layers.findIndex(l => l.id === id+"-outline");
    expect(i).toBeGreaterThan(0);
    const line = style.layers[i];
    if (line.type !== "line") throw Error(id);
    expect(line.minzoom,id).toBe(10);
    expect(style.layers[i-1]).toMatchObject({id:id+"-outline-casing",minzoom:10,source:line.source,paint:{"line-color":halo}});
  }
  for (const l of style.layers) if (l.type === "symbol") {
    expect(l.paint,l.id).toMatchObject({"text-halo-color":halo,"text-halo-blur":TYPE.blur});
  }
  const layer = (id: string) => style.layers.find(l=>l.id===id);
  for (const id of ["region-origin","region","cp-district","france-overview","ava-parent","rioja-boundary"]) {
    expect(layer(id+"-label")?.layout,id).toMatchObject({...TYPE.origin,"text-size":TYPE.overviewSize});
  }
  for (const suffix of ["", "-casing"]) {
    expect(layer("france-outline"+suffix)).toMatchObject({"source-layer":"areas", minzoom:10, maxzoom:12});
    expect(layer("france-detail-outline"+suffix)).toMatchObject({"source-layer":"outlines", minzoom:12});
  }
  expect(layer("lr-basin-geography-fill")).toMatchObject({minzoom:9,paint:{"fill-opacity":0}});
  expect(layer("priorat-paratge-label")?.layout).toMatchObject({"text-font":[TYPE.italic]});
  expect(layer("cp-cru-label")?.layout).toMatchObject({"text-font":[TYPE.bold]});
  if (sat) {
    expect(layer("world-imagery")?.paint).toMatchObject({"raster-saturation":-0.18});
    expect(layer("ortho")?.paint).not.toHaveProperty("raster-saturation");
  }
});

it("dims context once, preserves the selection overlay and restores the slider baseline", () => {
  const layers = {...DEFAULT_LAYERS, fillOpacity:0.5};
  const style = compose(atlasStyle(), "atlas", {...overlays,layers,selected:"climat"});
  expect(style.state?.fillScale.default).toBe(0.26);
  expect(fillScale(layers,null,{...EMPTY_PICK,vineyard:["v"],ava:["a"]})).toBe(0.26);
  expect(fillScale(layers,null,EMPTY_PICK)).toBe(0.5);
  expect(fillScale({...layers,fillOpacity:0},"x",EMPTY_PICK)).toBe(0);
  for (const id of ["aoc-fill","france-fill","ava-region-fill","priorat-fill","barolo-boundary-fill","cp-cru-fill"]) {
    expect(JSON.stringify(style.layers.find(l=>l.id===id)?.paint)).toContain('["global-state","fillScale"]');
  }
  expect(style.layers.find(l=>l.id==="selection-fill")?.paint).toMatchObject({"fill-opacity":0.22});
});

it("evaluates graded zoom stops at the requested percentage in MapLibre", () => {
  const style = compose(satelliteStyle(), "satellite", overlays);
  const fill = style.layers.find(l=>l.id==="aoc-fill");
  if (fill?.type !== "fill") throw Error("Missing climat fill");
  const state = {fillScale:1};
  const expression = createExpression(fill.paint?.["fill-opacity"], "fill-opacity", null, state);
  if (expression.result === "error") throw Error(JSON.stringify(expression.value));
  for (const [zoom, opacity] of [[6,.32],[8,.32],[10.5,.22],[13,.14],[15,.06],[17,.04]]) {
    expect(expression.value.evaluate({zoom}, {type:3, properties:{g:0}})).toBeCloseTo(opacity);
  }
  for (const scale of [1,0.37,0,1]) {
    state.fillScale = scale;
    expect(expression.value.evaluate({zoom:10.5}, {type:3, properties:{g:3}})).toBeCloseTo(0.6 * scale);
  }
});

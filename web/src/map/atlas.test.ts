import { countries } from "../components/drawerCountries";
import { setLocale, translate } from "../locale";
import { overviewPoints } from "./overviewPoints";
import { createExpression, diff, validateStyleMin, type StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { Map as MLMap } from "maplibre-gl";
import { afterEach, expect, it } from "vitest";
import { REGION_LIST } from "../regions";
import { OUTLINE_ZOOM, PALETTE, TYPE } from "./cartography";
import { DEFAULT_LAYERS } from "./extraLayers";
import { applyLegendFilters, DEFAULT_LEGEND_FILTERS } from "./legendFilters";
import { atlasStyle, baseStyle, compose, EMPTY_FC, EMPTY_PICK, fillScale, satelliteStyle, switchBasemap, type Basemap, type Overlays } from "./style";

const overlays: Overlays = {
  origin: "http://127.0.0.1:8090", selected: null, terrain: true, franceAvailable: true,
  regions: EMPTY_FC, analysis: "none", compare: [], profile: EMPTY_FC, pick: EMPTY_PICK,
  layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
};

it("draws global water and borders over relief even before adding wine overlays", () => {
  const style = atlasStyle();
  expect(style.sources.openfreemap).toMatchObject({type:"vector", url:"https://tiles.openfreemap.org/planet"});
  expect(style.layers.slice(3)).toMatchObject([
    {id:"atlas-coastline", type:"line", source:"openfreemap", "source-layer":"water"},
    {id:"atlas-water", type:"fill", source:"openfreemap", "source-layer":"water", paint:{"fill-opacity":1}},
    {id:"atlas-rivers", type:"line", source:"openfreemap", "source-layer":"waterway"},
    {id:"atlas-borders", type:"line", source:"openfreemap", "source-layer":"boundary",
      filter:["all",["==","admin_level",2],["!=","maritime",1]]},
    {id:"atlas-roads", type:"line", source:"openfreemap", "source-layer":"transportation", minzoom:8},
    {id:"atlas-places", type:"symbol", source:"openfreemap", "source-layer":"place", minzoom:8},
  ]);
});

it.each(REGION_LIST)("keeps Atlas relief global and 3D terrain regional for $id", region => {
  // AVA coverage is populated at runtime from the catalog.
  const config = region.elevation ? region : {...region, elevation: {
    tiles: `/tiles/ava-terrain-${region.id}/{z}/{x}/{y}.png`, bounds: region.box, attribution: "USGS",
  }};
  const style = compose(atlasStyle(), "atlas", {...overlays, config});
  expect(validateStyleMin(style).map(e => e.message)).toEqual([]);
  expect(style.sources.terrain).toMatchObject({type:"raster-dem", bounds:config.elevation!.bounds});
  expect(style.sources.hillshade).toEqual(style.sources.terrain);
  expect(style.sources["atlas-dem"]).toMatchObject({
    type:"raster-dem", encoding:"terrarium", tileSize:256, minzoom:0, maxzoom:12,
    tiles:["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    attribution:expect.stringContaining("Mapzen Terrain Tiles"),
  });
  expect(style.sources["atlas-dem"]).not.toHaveProperty("bounds");
  expect(style.sources.openfreemap).toEqual(atlasStyle().sources.openfreemap);
  expect(style.layers.slice(3,8)).toEqual(atlasStyle().layers.slice(3,8));
  const ids = style.layers.map(l => l.id);
  for (const id of ["france-fill", "ava-region-fill", "priorat-fill", "region-origin-label"]) {
    expect(ids.indexOf(id), id).toBeGreaterThan(ids.indexOf("atlas-borders"));
  }
  expect(JSON.stringify(style.sources)).not.toMatch(/\/ign\/|world-imagery/);
  expect(style.layers.slice(0,3)).toMatchObject([
    {type:"background", paint:{"background-color":"#f3ede2"}},
    {type:"color-relief", source:"atlas-dem", paint:{"color-relief-opacity":0.19}},
    {type:"hillshade", source:"atlas-dem", paint:{"hillshade-method":"multidirectional"}},
  ]);
  expect(style.sky?.["sky-color"]).toBe("#d6d1c5");
});

it.each(["atlas", "satellite"] as const)("pairs boundaries and harmonizes lettering on %s", base => {
  const sat = base === "satellite";
  const style = compose(sat ? satelliteStyle() : atlasStyle(), base, overlays);
  expect(style.sources.openfreemap).toMatchObject({type:"vector", url:"https://tiles.openfreemap.org/planet"});
  expect(style.layers.filter(l => l.type === "fill-extrusion").map(l => l.id)).toEqual(["buildings-3d"]);
  // Allow basemap reference lines and profiles, but no wine outlines in overview.
  expect(style.layers.filter(l => l.type === "line" && (l.minzoom ?? 0) < OUTLINE_ZOOM)
    .map(l => l.id).filter(id => !/^(river-line|profile-.+|.+-river(-hit)?)$/.test(id))).toEqual(
      base === "atlas" ? ["atlas-coastline", "atlas-rivers", "atlas-borders", "atlas-roads"] : []);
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
  expect(layer("lr-basin-geography-fill")).toMatchObject({minzoom:10,paint:{"fill-opacity":0}});
  expect(layer("priorat-paratge-label")?.layout).toMatchObject({"text-font":[TYPE.italic]});
  expect(layer("cp-cru-label")?.layout).toMatchObject({"text-font":[TYPE.bold]});
  if (sat) {
    expect(layer("world-imagery")?.paint).toMatchObject({"raster-saturation":-0.18});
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

it("shades satellite and Atlas from one global source each, with the regional DEM only for 3D", () => {
  const satellite = compose(satelliteStyle(), "satellite", overlays), atlas = compose(atlasStyle(), "atlas", overlays);
  expect(satellite.layers.some(l => l.id === "hillshade" || l.id.startsWith("atlas-"))).toBe(false);
  expect(satellite.sources).not.toHaveProperty("atlas-dem");
  expect(atlas.layers.filter(l => l.type === "hillshade").map(l => [l.id, l.source])).toEqual([["hillshade", "atlas-dem"]]);
});

it("switches a live map to exactly the style of the other basemap, showing one at a time", () => {
  const style = (base: Basemap) => compose(baseStyle(base), base, overlays);
  const shown = (s: StyleSpecification) => ["world-imagery", "atlas-water", "hillshade"].filter(id => s.layers.find(l => l.id === id)?.layout?.visibility === "visible");
  expect([shown(style("satellite")), shown(style("atlas"))]).toEqual([["world-imagery"], ["atlas-water", "hillshade"]]);
  const filtered = { ...DEFAULT_LEGEND_FILTERS, boundary: "outline", parents: false } as const;
  for (const [from, to] of [["satellite", "atlas"], ["atlas", "satellite"]] as const) {
    const live = JSON.parse(JSON.stringify(style(from))) as StyleSpecification;
    const layer = (id: string) => live.layers.find(l => l.id === id) as { layout?: Record<string, unknown>; paint?: Record<string, unknown> };
    const set = (part: "layout" | "paint") => (id: string, name: string, value: unknown) => {
      const { [name]: _, ...rest } = layer(id)[part] ?? {};
      layer(id)[part] = value === undefined ? rest : { ...rest, [name]: value };
    };
    const map = { getLayer: layer, getPaintProperty: (id: string, name: string) => layer(id).paint?.[name],
      setLayoutProperty: set("layout"), setPaintProperty: set("paint"),
      setLayerZoomRange: (id: string, minzoom: number) => { Object.assign(layer(id), { minzoom }); },
      setSky: (sky: StyleSpecification["sky"]) => { live.sky = sky; } } as unknown as MLMap;
    // Legend filters mask opacities that the other basemap may not set at all, so they come off for the switch.
    applyLegendFilters(map, REGION_LIST[0], filtered, DEFAULT_LAYERS);
    expect(diff(live, style(from))).not.toEqual([]);
    applyLegendFilters(map, REGION_LIST[0], DEFAULT_LEGEND_FILTERS, DEFAULT_LAYERS);
    switchBasemap(map, style(to));
    const left = diff(live, style(to)).filter(change => !String(change.args[1]).endsWith("-transition"));
    expect(left, to).toEqual([]);
  }
  expect(validateStyleMin(style("satellite"))).toEqual([]);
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

// Country picker fitBounds measured on a 1440 x 900 desktop, pitch/bearing 0.
const countryZoom = { france:5.37, italy:4.98, spain:6.39, portugal:5.31, germany:5.95, austria:6.76, united_states:3.84, chile:4.49, argentina:4.31, south_africa:5.95, australia:4.50, new_zealand:5.01 };

afterEach(() => setLocale("ko", false));

for (const lang of ["fr", "it", "es", "en", "ja", "ko"] as const) {
  for (const base of ["satellite", "atlas"] as const) {
    it.each(countries)(`shows localized overview labels and fills for $id (${base}, ${lang})`, async country => {
      const zoom = countryZoom[country.id];
      await setLocale(lang, false);
      const regions = {type:"FeatureCollection" as const, features:overviewPoints()};
      const sat = base === "satellite";
      const style = compose(sat ? satelliteStyle() : atlasStyle(), base, {...overlays, regions});
      const active = (id:string) => {
        const layer = style.layers.find(l => l.id === id)!;
        expect(layer, id).toBeDefined();
        expect(layer.minzoom ?? 0, id).toBeLessThanOrEqual(zoom);
        expect(layer.maxzoom ?? 24, id).toBeGreaterThan(zoom);
        expect(layer.layout?.visibility, id).not.toBe("none");
        return layer;
      };
      const opacity = (id:string, properties = {}, z = zoom) => {
        const layer = active(id);
        if (layer.type !== "fill") throw Error(id);
        const expr = createExpression(layer.paint?.["fill-opacity"], "fill-opacity", null, {fillScale:1});
        if (expr.result === "error") throw Error(JSON.stringify(expr.value));
        return expr.value.evaluate({zoom:z}, {type:3, properties});
      };
      const france = country.id === "france";
      const label = active(france ? "france-overview-label" : "region-origin-label");
      if (label.type !== "symbol") throw Error(label.id);
      expect(label.layout).toMatchObject({"text-max-width":0, "text-transform":"none"});
      const filter = createExpression(label.filter ?? true, "filter");
      const field = createExpression(label.layout?.["text-field"], "text-field");
      if (filter.result === "error" || field.result === "error") throw Error(label.id);
      if (france) {
        // The regional France MVT archive starts at z6; these French sources start at z5.
        expect(opacity("aoc-fill",{g:0})).toBeGreaterThan(0);
        expect(opacity("rh-fill")).toBeGreaterThan(0);
      }
      const source = style.sources[label.source];
      if (source.type !== "geojson" || typeof source.data === "string" || source.data.type !== "FeatureCollection") throw Error(label.source);
      for (const r of country.regions) {
        if (france && !r.france) continue; // separate district labels, not france-overview
        if (!france) {
          const ava = r.appellationKind === "ava";
          const fill = ava ? "ava-region-fill" : r.id+"-boundary-fill";
          expect(opacity(fill,{region:r.id}), r.id).toBeCloseTo(sat ? .43 : .53);
          expect(opacity(fill,{region:r.id},10)).toBeCloseTo(ava ? .42 : r.boundary?.overlapping ? .05 : r.originClassification ? .035 : .26);
          const detail = style.layers.find(l => l.id === (ava ? "ava-parent-label" : r.id+"-boundary-label"));
          // Catch-alls without outlines name their places at once; elsewhere the region's own name comes first.
          if (r.boundary?.labelMinzoom != null) expect(detail?.minzoom, r.id).toBeLessThan(zoom);
          else expect(detail?.minzoom).toBeGreaterThan(zoom);
        }
        const points = source.data.features.filter(f => (f.properties?.regionId ?? f.properties?.region) === r.id);
        if (r.catchAll) { // "Other US AVAs" has no single place to name.
          expect(points, r.id).toHaveLength(0);
          continue;
        }
        expect(points, r.id).toHaveLength(1);
        const feature = {type:1 as const, properties:points[0].properties!};
        expect(filter.value.evaluate({zoom}, feature), r.id).toBe(true);
        if (!france && !r.originClassification) {
          expect(filter.value.evaluate({zoom:7}, feature), r.id).toBe(false);
        }
        const name = field.value.evaluate({zoom}, feature).toString();
        expect(name).toBe(translate(r.name));
        expect(name).not.toMatch(/\n/);
        if (lang === "ko") expect(name).toMatch(/[가-힣]/);
        if (lang !== "ko" && lang !== "ja") expect(name).toMatch(/^[\p{Script=Latin}\P{L}]+$/u);
      }
      if (country.id === "spain") {
        expect(opacity("rioja-boundary-fill",{fill_opacity:0})).toBe(0);
        expect(opacity("rioja-boundary-fill",{fill_opacity:.16})).toBeCloseTo(sat ? .43 : .53);
      }
    });
  }
}

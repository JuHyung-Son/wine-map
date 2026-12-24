// Unified map standard (AGENTS.md): one Esri satellite, one OpenFreeMap Atlas, static 3D terrain, parcels off by default.
// Saves the named views, then opens every region on both basemaps. Fails on console or page errors, failed map tiles,
// and any request to the removed /ign relay.
//   CHROME=… node web/scripts/map-standard.mjs [base_url] [out_dir] [views | sweep | sweep:1/3 | view-name]
// US_AVA_TERRAIN=<server> takes the us-ava-terrain tiles from that server while the archive is not on the tile host yet.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { launch } from "./browser.mjs";

const [base = "http://127.0.0.1:8090", out = ".tmp/shots/map-standard", only] = process.argv.slice(2);
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):/, "local checks only");
const AVE = [-8.262, 41.452, 14.4, -30, 60];
// [file, region, [lng, lat, zoom, bearing, pitch], basemap, parcels turned on]
const VIEWS = [
  ["portugal-ave-sat-3d", "vinho-verde", AVE, "satellite"],
  ["portugal-ave-parcels-on", "vinho-verde", AVE, "satellite", true],
  ["france-sat-3d", "burgundy", [4.955, 47.17, 14, -78, 60], "satellite"],
  ["france-atlas", "burgundy", [4.9, 47.1, 11.2, 0, 0], "atlas"],
  ["italy-sat-3d", "barolo", [7.95, 44.61, 13.6, -40, 60], "satellite"],
  ["italy-atlas", "barolo", [7.97, 44.63, 11.3, 0, 0], "atlas"],
  ["spain-sat-3d", "priorat", [0.79, 41.2, 13.2, -30, 60], "satellite"],
  ["spain-atlas", "rioja", [-2.5, 42.45, 10.2, 0, 0], "atlas"],
  ["us-ava-sat-3d", "us-ava", [-120.2, 47.87, 11.8, -40, 60], "satellite"],
  ["us-napa-atlas", "napa", [-122.38, 38.42, 11, 0, 0], "atlas"],
  ["australia-sat-3d", "barossa", [138.96, -34.56, 12.6, -60, 60], "satellite"],
  ["australia-atlas", "barossa", [138.95, -34.52, 10.6, 0, 0], "atlas"],
];

/** Satellite preview on the layer button (web/src/map/imagery.ts), not map traffic. */
const THUMBNAIL = "/13/2874/4208";

const browser = await launch();
await mkdir(out, { recursive: true });

async function open(query, storage = {}, context) {
  context ??= await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(values => { for (const [k, v] of Object.entries(values)) localStorage.setItem(k, v); }, storage);
  const page = await context.newPage();
  const seen = { problems: [], relay: [], esri: 0, openfreemap: 0, terrain: 0 };
  // The app asks once whether an optional archive exists and otherwise uses its GeoJSON.
  const optional = url => /\/tiles\/[^/]+\/tile\.json$/.test(url);
  page.on("console", m => { if (m.type() === "error" && !optional(m.location().url)) seen.problems.push(`console: ${m.text().slice(0, 200)} ${m.location().url}`); });
  page.on("pageerror", e => seen.problems.push(`page: ${e.message}`));
  page.on("request", r => { if (new URL(r.url()).pathname.startsWith("/ign/")) seen.relay.push(r.url()); });
  page.on("response", r => {
    const url = r.url();
    if (r.status() >= 400 && !(r.status() === 404 && optional(url))) seen.problems.push(`${r.status()} ${url}`);
    else if (url.includes("server.arcgisonline.com")) { if (!url.endsWith(THUMBNAIL)) seen.esri++; }
    else if (url.includes("tiles.openfreemap.org")) seen.openfreemap++;
    else if (/\/tiles\/[^/]*terrain/.test(url)) seen.terrain++;
  });
  if (process.env.US_AVA_TERRAIN) await page.route(/\/tiles\/us-ava-terrain\//, async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/current/, "");
    const response = await fetch(process.env.US_AVA_TERRAIN + path);
    await route.fulfill({ status: response.status, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: Buffer.from(await response.arrayBuffer()) });
  });
  await page.goto(`${base}/?debug&lang=en&${query}`);
  await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"), null, { timeout: 30000 });
  return { page, seen, context, close: () => context.close() };
}
const settle = page => page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 200 });
const check = (seen, name) => {
  assert.deepEqual(seen.problems, [], name);
  assert.deepEqual(seen.relay, [], `${name}: removed relay requests`);
};
const rasters = page => page.evaluate(() => {
  const { sources, layers } = window.__map.getStyle();
  return layers.filter(l => sources[l.source]?.type === "raster" && l.layout?.visibility !== "none" && !["slope", "aspect"].includes(l.source)).map(l => l.source);
});

async function view([name, region, [lng, lat, zoom, bearing, pitch], basemap, parcels]) {
  const { page, seen, close } = await open(`region=${region}${pitch ? "&terrain=1" : ""}`, { "winegis.basemap": basemap });
  await page.waitForFunction(on => !window.__map.isMoving() && !!window.__map.getTerrain() === on, !!pitch, { timeout: 30000 });
  await page.evaluate(camera => window.__map.jumpTo(camera), { center: [lng, lat], zoom, bearing, pitch });
  await settle(page);
  const drawn = () => page.evaluate(() => {
    const layers = window.__map.getStyle().layers.map(l => l.id).filter(id => id.endsWith("-vineyard-parcels-fill"));
    return window.__map.queryRenderedFeatures({ layers }).length;
  });
  assert.equal(await drawn(), 0, `${name}: parcels are drawn by default`);
  if (parcels) {
    await page.locator(".layer-tile").click();
    await page.getByRole("checkbox", { name: /Vineyard parcels/ }).check();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await settle(page);
    assert.ok(await drawn() > 20, `${name}: only ${await drawn()} parcels after turning them on`);
    await page.evaluate(() => window.__map.jumpTo({ zoom: 11.9 }));
    await settle(page);
    assert.equal(await drawn(), 0, `${name}: parcels drawn below z12`);
    await page.evaluate(z => window.__map.jumpTo({ zoom: z }), zoom);
    await settle(page);
  }
  const elevation = await page.evaluate(c => window.__map.queryTerrainElevation(c), [lng, lat]);
  if (pitch) assert.ok(elevation > 1 && seen.terrain > 0, `${name}: flat terrain (${elevation} m)`);
  assert.deepEqual(await rasters(page), basemap === "satellite" ? ["world-imagery"] : []);
  assert.ok(basemap === "satellite" ? seen.esri > 0 : seen.openfreemap > 0 && seen.esri === 0, `${name}: wrong basemap traffic`);
  await page.waitForTimeout(700); // labels fade in
  await page.screenshot({ path: `${out}/${name}.png` });
  check(seen, name);
  console.log(name, JSON.stringify({ esri: seen.esri, openfreemap: seen.openfreemap, terrain: seen.terrain, elevation: elevation && Math.round(elevation), errors: 0, relay: 0 }));
  await close();
}

/** Every region id of the RegionId type, opened with its own camera. */
async function regionIds() {
  const source = await readFile(new URL("../src/regions.ts", import.meta.url), "utf8");
  const named = source.match(/export type RegionId = ([^;]+);/)[1].match(/"[^"]+"/g).map(s => s.slice(1, -1));
  const french = [...source.match(/FRANCE_REGION_SPECS = \[([\s\S]*?)\] as const/)[1].matchAll(/^\s*\["([a-z-]+)"/gm)].map(m => m[1]);
  return [...named, ...french];
}
// A flagship AVA gets 3D from the server's elevation index, which a local dataset may not hold in full.
const avas = await (await fetch(`${base}/api/avas`)).json();
const without3d = new Set(avas.entries.map(e => e.region).filter(id => id !== "us-ava" && !avas.terrain_regions?.[id]));
if (without3d.size) console.log(`no elevation index on this server, 3D not checked: ${[...without3d].join(", ")}`);
async function sweep(id) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }); // shared, so Atlas reuses the HTTP cache
  const took = [];
  try {
    for (const basemap of ["satellite", "atlas"]) {
      const start = Date.now(), name = `${id} ${basemap}`;
      const { page, seen } = await open(`region=${id}&terrain=1`, { "winegis.basemap": basemap }, context);
      if (!without3d.has(id)) {
        await page.waitForFunction(() => !!window.__map.getTerrain(), null, { timeout: 30000 }).catch(() => assert.fail(`${name}: no 3D terrain`));
        assert.equal(await page.locator(".terrain-ctrl button").isDisabled(), false, name);
      }
      assert.deepEqual(await rasters(page), basemap === "satellite" ? ["world-imagery"] : [], name);
      await settle(page);
      check(seen, name);
      await page.close();
      took.push(`${((Date.now() - start) / 1000).toFixed(1)} s`);
    }
    console.log(id, took.join(" / "));
  } finally {
    await context.close(); // a leaked 3D page slows every later one
  }
}

// More than three 3D pages at once starve each other on one GPU.
async function pool(items, size, run) {
  const queue = [...items], failures = [];
  await Promise.all(Array.from({ length: size }, async () => {
    for (let item; (item = queue.shift()) !== undefined;) await run(item).catch(e => failures.push(`${Array.isArray(item) ? item[0] : item}: ` + e.message.split("\n").slice(0, 12).join("\n")));
  }));
  return failures;
}
try {
  const shard = only?.match(/^sweep(?::(\d+)\/(\d+))?$/);
  const failures = shard ? [] : await pool(VIEWS.filter(([name]) => !only || only === "views" || name === only), 3, view);
  if (!only || shard) {
    const [part, parts] = [Number(shard?.[1] ?? 1), Number(shard?.[2] ?? 1)];
    const ids = (await regionIds()).filter((_, i) => i % parts === part - 1);
    const failed = await pool(ids, 3, sweep);
    failures.push(...failed);
    console.log(`${ids.length - failed.length}/${ids.length} regions: 3D, shared basemaps, 0 errors, 0 relay requests`);
  }
  if (failures.length) { console.error(failures.join("\n---\n")); process.exitCode = 1; }
} finally {
  await browser.close();
}

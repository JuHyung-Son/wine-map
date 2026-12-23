// Vineyard parcels (포도밭 필지) of Tuscany, Portugal and California: hidden below zoom 12, drawn in the
// right place above it on satellite and atlas, explained in the legend, off until the layer card turns them on.
//   CHROME=… node web/scripts/vineyard-parcels.mjs [base_url] [out_dir] [tuscany|portugal|california]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const [base = "http://127.0.0.1:8090", out = ".tmp/shots/vineyard-parcels", only] = process.argv.slice(2);
const SETS = {
  tuscany: { lang: "en", far: [11.2, 43.25, 9], tilt: ["montalcino", [11.489, 43.05], 14.2, 20], views: {
    montalcino: [11.49, 43.055, 13.6], bolgheri: [10.6, 43.225, 13.6], "chianti-classico": [11.3, 43.47, 13.6] } },
  portugal: { lang: "ko", far: [-7.55, 41.17, 9], tilt: ["douro", [-7.545, 41.185], 14.2, -20], views: { douro: [-7.545, 41.185, 13.6] } },
  california: { lang: "en", far: [-122.4, 38.45, 9], tilt: ["napa", [-122.42, 38.44], 13.8, -40], views: {
    napa: [-122.405, 38.44, 13.6], "paso-robles": [-120.75, 35.6, 13.4] } },
};
const TEXT = { en: { layers: "Layers", satellite: "Satellite", atlas: "Atlas", parcels: "Vineyard parcels" }, ko: { layers: "레이어", satellite: "위성", atlas: "아틀라스", parcels: "포도밭 필지" } };

await mkdir(out, { recursive: true });
const browser = await launch();

async function open(name, set, region) {
  const t = TEXT[set.lang], source = `${name}-vineyard-parcels`, layer = `${source}-fill`, problems = [];
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", e => problems.push(e.message));
  page.on("response", r => { if (r.url().includes(`${source}/`) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${base}/?debug&lang=${set.lang}&region=${region}`);
  await page.waitForFunction(id => window.__map?.getLayer(id), layer, { timeout: 30000 });
  return {
    page, t, layer, problems,
    shot: file => page.screenshot({ path: `${out}/${name}-${file}.png` }),
    count: () => page.evaluate(id => window.__map.queryRenderedFeatures({ layers: [id] }).length, layer),
    basemap: async label => {
      await page.locator(".layer-tile").click();
      await page.getByRole("radio", { name: label }).click();
      await page.keyboard.press("Escape");
      await page.waitForFunction(id => window.__map.getLayer(id), layer);
    },
    turnOn: async () => {
      await page.locator(".layer-tile").click();
      const box = page.getByRole("checkbox", { name: new RegExp(t.parcels) });
      assert.equal(await box.isChecked(), false, `${region}: parcels are on by default`);
      await box.check();
      await page.keyboard.press("Escape");
    },
    // Our tiles must arrive; the background gets a limited time.
    view: async ([lng, lat, zoom], extra = {}) => {
      await page.evaluate(camera => window.__map.jumpTo(camera), { center: [lng, lat], zoom, pitch: 0, bearing: 0, ...extra });
      await page.waitForFunction(id => window.__map.getZoom() < 12 || window.__map.isSourceLoaded(id), source, { timeout: 30000 });
      await page.waitForFunction(() => window.__map.areTilesLoaded(), null, { timeout: 15000 }).catch(() => console.log(`${name} ${region}: background still loading`));
      await page.waitForTimeout(700);
    },
  };
}

async function checkPlace(name, set, region) {
  const { page, t, layer, problems, shot, count, basemap, turnOn, view } = await open(name, set, region);
  await view(set.views[region]);
  assert.equal(await count(), 0, `${region}: parcels drawn before they are turned on`);
  await turnOn();
  for (const kind of ["satellite", "atlas"]) {
    await basemap(t[kind]);
    await view(set.views[region]);
    const drawn = await count();
    assert.ok(drawn > 20, `${region} ${kind}: only ${drawn} parcels drawn`);
    await shot(`${region}-${kind}`);
    console.log(`${region} ${kind}: ${drawn} parcels`);
  }
  // Several legend rows fold into one button, so the row can be present but closed.
  await page.locator(".legends").getByText(t.parcels, { exact: true }).first().waitFor({ state: "attached", timeout: 10000 });

  // The layer card hides only this layer.
  await page.locator(".layer-tile").click();
  const box = page.getByRole("checkbox", { name: new RegExp(t.parcels) });
  await box.uncheck();
  await page.waitForFunction(id => window.__map.queryRenderedFeatures({ layers: [id] }).length === 0, layer);
  await box.check();
  await page.waitForFunction(id => window.__map.queryRenderedFeatures({ layers: [id] }).length > 0, layer);
  assert.deepEqual(problems, []);
  await page.close();
}

async function checkZoomAndTerrain(name, set) {
  const [region, center, zoom, bearing] = set.tilt;
  const { page, t, problems, shot, count, basemap, turnOn, view } = await open(name, set, region);
  await basemap(t.satellite);
  await turnOn();
  await view(set.far);
  assert.equal(await count(), 0, `${name}: parcels drawn at z${set.far[2]}`);
  await shot("overview-hidden");
  await view([...set.far.slice(0, 2), 11.9]);
  assert.equal(await count(), 0, `${name}: parcels drawn at z11.9`);
  await page.locator(".terrain-ctrl button").click();
  await page.waitForFunction(() => window.__map.getTerrain() && window.__map.getPitch() > 10, null, { timeout: 20000 });
  await page.waitForFunction(() => !window.__map.isMoving(), null, { timeout: 20000 });
  await view([...center, zoom], { pitch: 62, bearing });
  assert.ok(await count() > 20, `${name}: no parcels in 3D`);
  await shot(`${region}-3d`);
  assert.deepEqual(problems, []);
  await page.close();
}

try {
  for (const [name, set] of Object.entries(SETS).filter(([name]) => !only || name === only)) {
    // One page per place: most of the time is spent waiting for public imagery servers.
    await Promise.all([...Object.keys(set.views).map(region => checkPlace(name, set, region)), checkZoomAndTerrain(name, set)]);
    console.log(`${name} OK`);
  }
} finally {
  await browser.close();
}

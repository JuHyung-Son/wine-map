// CHROME=... node web/scripts/rain3d.mjs http://127.0.0.1:8090 verify-shots
// Rain in 3D over the wine regions, with the real weather of fixed past days. Needs the network (NASA POWER, tiles).
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? ".tmp/rain3d";
const viewport = { width: 1440, height: 900 };
const errors = [];
await mkdir(out, { recursive: true });
const browser = await launch();

async function open(query, [lng, lat, zoom, pitch, bearing = 0]) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", e => errors.push(`${query}: ${e.message}`));
  page.on("console", m => { if (m.type() === "error" && /webgl|shader|gl_|rain:/i.test(m.text())) errors.push(`${query}: ${m.text()}`); });
  await page.goto(`${base}/?debug&lang=ko&${query}`);
  await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"), null, { timeout: 45000 });
  await page.waitForFunction(() => !window.__map.isMoving());
  await page.evaluate(camera => window.__map.jumpTo(camera), { center: [lng, lat], zoom, pitch, bearing });
  return page;
}
const settle = async page => {
  await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 45000 })
    .catch(() => console.log("tiles still loading:", page.url()));
  // The regions' weather follows the camera after a pause.
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
};
/** Share of the pixels in a box around a place that change between frames, without the drifting clouds and the streamlines on their own canvas. */
const motion = (page, place, size = 90) => page.evaluate(async ({ place, size }) => {
  const map = window.__map, canvas = map.getCanvas(), { x, y } = map.project(place), scale = canvas.width / canvas.clientWidth;
  const read = () => new Promise(resolve => {
    map.once("render", () => {
      const copy = new OffscreenCanvas(size, size), ctx = copy.getContext("2d");
      ctx.drawImage(canvas, x * scale - size / 2, y * scale - size / 2, size, size, 0, 0, size, size);
      resolve(ctx.getImageData(0, 0, size, size).data);
    });
    map.triggerRepaint();
  });
  map.setLayerZoomRange("weather-clouds", 23, 24);
  const before = await read();
  await new Promise(resolve => setTimeout(resolve, 250));
  const after = await read();
  map.setLayerZoomRange("weather-clouds", 0, 24);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 2] - after[i + 2]) > 24) changed++;
  return changed / (size * size);
}, { place, size });
const ink = page => page.evaluate(() => {
  const canvas = document.querySelector("canvas.wind-flow");
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  let painted = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 20) painted++;
  return painted;
});
const simplePanel = async page => {
  assert.equal(await page.locator(".sunlight-fx, .sunlight-flow").count(), 0);
  const buttons = await page.locator(".sunlight-card button").allInnerTexts();
  for (const gone of ["라이트", "켬", "끔", "바람 흐름"]) assert.ok(!buttons.includes(gone), gone);
};

const BORDEAUX = [-0.5, 44.9], BURGUNDY = [4.4, 47.1];
const checks = {
  async bordeaux() {
    const page = await open("region=bordeaux&terrain=1&sun=2023-11-04-1000", [-0.25, 44.87, 12.2, 62, 20]);
    await settle(page);
    await simplePanel(page);
    assert.ok(await page.evaluate(() => !!window.__map.getTerrain()), "3D terrain");
    const moving = await motion(page, await page.evaluate(() => window.__map.getCenter().toArray()), 400);
    await page.screenshot({ path: `${out}/01-bordeaux-3d-rain.png` });
    assert.ok(moving > 0.005, `rain falls: ${moving}`);
    console.log("bordeaux", moving, "panel:", (await page.locator(".sunlight-weather").innerText()).replace(/\s+/g, " "));
  },
  async france() {
    const page = await open("region=bordeaux&terrain=1&sun=2026-04-11-1200", [2, 45.7, 6.1, 45]);
    await settle(page);
    const [wet, dry] = [await motion(page, BORDEAUX), await motion(page, BURGUNDY)];
    await page.screenshot({ path: `${out}/02-france-multi-region.png` });
    console.log("france: Bordeaux", wet, "Burgundy", dry);
    assert.ok(wet > 0.01, `Bordeaux is wet: ${wet}`);
    assert.ok(dry < 0.001, `Burgundy is dry: ${dry}`);
  },
  async dry() {
    const page = await open("region=burgundy&terrain=1&sun=2026-05-13-1400", [4.86, 47.05, 11.5, 55]);
    await page.waitForFunction(() => {
      const canvas = document.querySelector("canvas.wind-flow");
      return canvas && canvas.width > 0 && canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 20);
    }, null, { timeout: 30000 });
    await settle(page);
    await simplePanel(page);
    const painted = await ink(page), moving = await motion(page, [4.86, 47.05], 400);
    await page.screenshot({ path: `${out}/03-dry-wind-auto.png` });
    console.log("dry: wind ink", painted, "rain", moving);
    assert.ok(painted > 2000 && moving < 0.001);
  },
};
for (const [name, region, camera] of [
  ["france", "burgundy", [4.86, 47.05, 11, 55]], ["italy", "barolo", [7.95, 44.61, 11.5, 55]], ["spain", "rioja", [-2.4, 42.45, 10, 55]],
  ["usa", "napa", [-122.4, 38.45, 10.8, 55]], ["australia", "barossa", [138.95, -34.55, 10.5, 55]],
]) checks[`country-${name}`] = async () => {
  const page = await open(`region=${region}&terrain=1&sun=2026-04-11-1200`, camera);
  for (const basemap of ["satellite", "atlas"]) {
    if (basemap === "atlas") {
      await page.locator(".layer-tile").click();
      await page.getByRole("radio", { name: "아틀라스" }).click({ force: true });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => window.__basemap() === "atlas", null, { timeout: 20000 });
    }
    await settle(page);
    assert.ok(await page.evaluate(() => !!window.__map.getLayer("weather-rain") && !!window.__map.getLayer("weather-clouds") && !!window.__map.getTerrain()), `${name} ${basemap}: layer and terrain`);
    assert.equal(await page.evaluate(() => window.__map.getCanvas().getContext("webgl2").getError()), 0);
    await page.screenshot({ path: `${out}/04-${name}-${basemap}.png` });
  }
  console.log(name, "passed");
};

const only = process.argv[4]?.split(",");
const results = [];
const queue = Object.entries(checks).filter(([name]) => !only || only.some(o => name.startsWith(o)));
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let next; next = queue.shift();) await next[1]().catch(error => results.push(`${next[0]}: ${error.message}`));
}));
await browser.close();
assert.deepEqual([...results, ...errors], []);

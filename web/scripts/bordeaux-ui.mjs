// Bordeaux legends, layer card height, 3D buildings (shots 31-35).
// Usage: CHROME=... node scripts/bordeaux-ui.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";
import assert from "node:assert/strict";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
const failedDEM = [];
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text().slice(0, 160)));
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (res) => {
  if (res.url().includes("/tiles/france-terrain-unified/") && res.status() >= 400) failedDEM.push(res.url());
});
const idle = () =>
  page.waitForFunction(() => { const m = window.__map; return m?.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 60000, polling: 100 });
const fps = () =>
  page.evaluate(
    () =>
      new Promise((res) => {
        const m = window.__map;
        m.easeTo({ bearing: m.getBearing() + 40, duration: 1700 });
        let n = 0;
        const s = performance.now();
        const f = (t) => (++n, t - s < 1500 ? requestAnimationFrame(f) : res(Math.round((n * 1000) / (t - s))));
        requestAnimationFrame(f);
      }),
  );
const legends = () => page.$$eval(".legends .legend", (uls) => uls.map((u) => u.getAttribute("aria-label")));
const r = {};

await page.goto(`${base}/?debug&lang=ko`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily
await idle();
r.burgundyLegends = await legends();

await page.click(".region-seg button:has-text('보르도')");
await page.waitForTimeout(1800);
await idle();
r.bordeauxLegends = await legends();

// layer card: lieux-dits disabled, height unchanged when soil goes on
await page.click(".layer-tile");
await page.waitForSelector(".layer-card");
r.labels = await page.$$eval(".layer-card .check", (ls) => ls.map((l) => l.textContent.trim()));
r.lieuxditsDisabled = await page.locator(".layer-card .check:has-text('리외디') input").isDisabled();
const h0 = await page.locator(".layer-card").boundingBox();
r.thumbs = await page.$$eval(".layer-card img", (is) => is.map((i) => i.complete && i.naturalWidth > 0));
r.legendsHiddenUnderCard = await page.locator(".legends").isHidden();
await page.click(".layer-card .check:has-text('토양')");
await page.waitForTimeout(200);
const h1 = await page.locator(".layer-card").boundingBox();
r.cardSame = h0.height === h1.height && h0.y === h1.y;
r.sliderEnabled = await page.getByRole("slider", {name:"토양 레이어 불투명도"}).isEnabled();
await page.screenshot({ path: `${out}/31-bx-card.png` });
await page.click(".layer-tile");
await page.evaluate(() => window.__map.jumpTo({ center: [-0.67, 45.04], zoom: 12.2 }));
await idle();
r.soilLegends = await legends();
await page.screenshot({ path: `${out}/32-bx-soil-legend.png` });

// AOC colours by sub-region, soil off
await page.click(".layer-tile");
await page.click(".layer-card .check:has-text('토양')");
await page.click(".layer-tile");
await page.evaluate(() => window.__map.jumpTo({ center: [-0.45, 44.95], zoom: 9.3 }));
await idle();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/33-bx-aoc-colours.png` });

// Bordeaux city tilted: buildings rise
await page.evaluate(() => window.__map.jumpTo({ center: [-0.5715, 44.8425], zoom: 16.4, pitch: 0 }));
await idle();
r.flatBuildings = await page.evaluate(() => window.__map.getLayoutProperty("buildings-3d", "visibility"));
// The 3D button adds ground relief as well as extruded buildings.
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2000);
await idle();
await page.evaluate(() => window.__map.jumpTo({ bearing: -30 }));
await idle();
await page.waitForTimeout(500);
r.bxPitch = await page.evaluate(() => Math.round(window.__map.getPitch()));
r.tiltBuildings = await page.evaluate(() => window.__map.getLayoutProperty("buildings-3d", "visibility"));
r.renderedBuildings = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["buildings-3d"] }).length);
await page.screenshot({ path: `${out}/34-bx-buildings.png` });
r.fpsBuildings = await fps();

const heights = () => page.evaluate(() =>
  [[-0.155, 44.894], [-0.152, 44.892]].map((point) => window.__map.queryTerrainElevation(point)),
);
await page.evaluate(() => window.__map.jumpTo({ center: [-0.154, 44.893], zoom: 14.5, pitch: 55, bearing: 0 }));
await idle();
r.saintEmilionHeights = await heights();
assert.ok(r.saintEmilionHeights.every((h) => Number.isFinite(h) && h > 0), `Saint-Émilion ground heights: ${r.saintEmilionHeights}`);
assert.ok(Math.abs(r.saintEmilionHeights[0] - r.saintEmilionHeights[1]) > 8, `expected Saint-Émilion relief: ${r.saintEmilionHeights}`);
await page.screenshot({ path: `${out}/34-bx-saint-emilion-terrain.png` });

// Burgundy village with 3D terrain: buildings sit on the relief
await page.click(".region-seg button:has-text('부르고뉴')");
await page.waitForTimeout(1500);
await idle();
r.terrainOffAfterSwitch = await page.evaluate(() => window.__map.getTerrain() === null && window.__map.getPitch() === 0 && window.__map.getBearing() === 0);
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2200);
await page.evaluate(() => window.__map.jumpTo({ center: [4.9585, 47.1605], zoom: 16.3, pitch: 64, bearing: 70 }));
await idle();
await page.waitForTimeout(500);
r.terrainBuildings = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["buildings-3d"] }).length);
r.burgundyElevation = await page.evaluate(() => window.__map.queryTerrainElevation([4.9585, 47.1605]));
await page.screenshot({ path: `${out}/35-burgundy-buildings.png` });
r.fpsTerrainBuildings = await fps();

// A shared 3D view starts with the default region, then loads the Bordeaux DEM.
const shared = `${base}/?debug&lang=ko&kind=bx&id=bx-saint-emilion&terrain=1&view=-0.154,44.893,14.5,0,55`;
const sharedRelief = async () => {
  await page.waitForFunction(() => {
    const m = window.__map;
    if (!m?.getTerrain() || !m.isSourceLoaded("terrain")) return false;
    const upper = m.queryTerrainElevation([-0.155, 44.894]);
    const lower = m.queryTerrainElevation([-0.152, 44.892]);
    return lower > 0 && upper - lower > 8;
  }, null, { timeout: 60000 });
};
await page.goto(shared);
await sharedRelief();
await page.reload();
await sharedRelief();
r.sharedTerrainRestored = true;

r.errors = errors;
console.log(JSON.stringify(r, null, 1));
await browser.close();
assert.deepEqual(failedDEM, []);
assert.ok(r.renderedBuildings > 0, "보르도 3D 건물이 유지되어야 합니다");
assert.ok(r.terrainOffAfterSwitch, "산지 전환 후 지형과 카메라가 2D로 초기화되어야 합니다");
assert.ok(r.burgundyElevation > 100, "부르고뉴의 지형이 유지되어야 합니다");

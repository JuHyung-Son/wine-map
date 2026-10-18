// Bordeaux legends, layer card height, 3D buildings (shots 31-35).
// Usage: CHROME=... node scripts/bordeaux-ui.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";
import assert from "node:assert/strict";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text().slice(0, 160)));
page.on("pageerror", (e) => errors.push(e.message));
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

await page.goto(`${base}/?debug`);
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
r.sliderEnabled = await page.locator(".layer-card input[type=range]").isEnabled();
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
r.flatBuildings = await page.evaluate(() => window.__map.getLayoutProperty("bati-3d", "visibility"));
// the 3D button in Bordeaux: flat tilt, buildings rise
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2000);
await idle();
await page.evaluate(() => window.__map.jumpTo({ bearing: -30 }));
await idle();
await page.waitForTimeout(500);
r.bxPitch = await page.evaluate(() => Math.round(window.__map.getPitch()));
r.tiltBuildings = await page.evaluate(() => window.__map.getLayoutProperty("bati-3d", "visibility"));
r.renderedBuildings = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["bati-3d"] }).length);
await page.screenshot({ path: `${out}/34-bx-buildings.png` });
r.fpsBuildings = await fps();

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
r.terrainBuildings = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["bati-3d"] }).length);
await page.screenshot({ path: `${out}/35-burgundy-buildings.png` });
r.fpsTerrainBuildings = await fps();
r.errors = errors;
console.log(JSON.stringify(r, null, 1));
await browser.close();
assert.ok(r.terrainOffAfterSwitch, "산지 전환 후 지형과 카메라가 2D로 초기화되어야 합니다");

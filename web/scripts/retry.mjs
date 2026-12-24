// Tile retry: the first request of every tile of our own fails with 502; the
// map must still load every tile without errors. Use a server without WINEMAP_TILES_ORIGIN.
// Usage: CHROME=... node scripts/retry.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const seen = new Set();
const r = { injected: 0, retried: 0, consoleErrors: [] };
await page.route(/\/tiles\/[^?]+\/\d+\/\d+\/\d+/, async (route) => {
  const url = route.request().url();
  if (!seen.has(url)) {
    seen.add(url);
    r.injected++;
    return route.fulfill({ status: 502, body: "" });
  }
  r.retried++;
  return route.continue();
});
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && r.consoleErrors.push(m.text().slice(0, 160)));
page.on("pageerror", (e) => r.consoleErrors.push(e.message));
await page.goto(`${base}/?debug&lang=ko`);
await page.waitForSelector(".region-chips .chip");
// the map is its own lazily loaded chunk: wait for it, not just the shell
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 });
const idle = () => page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 60000, polling: 100 });
// MapLibre "error" events (failed tiles) after start
await page.evaluate(() => {
  window.__tileErrors = 0;
  window.__map.on("error", () => window.__tileErrors++);
});
await idle();
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.165], zoom: 15 }));
await idle();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/29-retry-satellite.png` });
r.climatsLoaded = await page.evaluate(() => window.__map.isSourceLoaded("climats"));
// The same tiles after a basemap switch
await page.click(".layer-tile");
await page.click(".layer-card .layer-group button:has-text('아틀라스')");
await page.click(".layer-tile");
await page.waitForTimeout(1500);
await idle();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/30-retry-atlas.png` });
r.atlasLoaded = await page.evaluate(() => window.__basemap() === "atlas" && window.__map.isSourceLoaded("climats") && window.__map.isSourceLoaded("openfreemap"));
r.tileErrors = await page.evaluate(() => window.__tileErrors);
await page.click(".layer-tile");
await page.waitForTimeout(2500);
r.thumbs = await page.evaluate(() => [...document.querySelectorAll(".layers img")].map((i) => i.complete && i.naturalWidth > 0));
await page.click(".layer-tile");
console.log(JSON.stringify(r, null, 1));
await browser.close();

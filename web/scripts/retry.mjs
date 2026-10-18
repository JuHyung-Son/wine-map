// IGN tile retry: the first request of every IGN tile fails with 400; the
// map must still load every tile without errors.
// Usage: CHROME=... node scripts/retry.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const seen = new Set();
const r = { injected: 0, retried: 0, consoleErrors: [] };
await page.route(/\/ign\/(wmts|tms)\//, async (route) => {
  const url = route.request().url();
  if (!seen.has(url)) {
    seen.add(url);
    r.injected++;
    return route.fulfill({ status: 400, body: "" });
  }
  r.retried++;
  return route.continue();
});
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && r.consoleErrors.push(m.text().slice(0, 160)));
page.on("pageerror", (e) => r.consoleErrors.push(e.message));
await page.goto(`${base}/?debug`);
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
r.orthoLoaded = await page.evaluate(() => window.__map.isSourceLoaded("ortho"));
// Plan IGN vector tiles go through the same protocol (worker -> main thread)
await page.click(".layer-tile");
await page.click(".layer-card .layer-group button:has-text('지도')");
await page.click(".layer-tile");
await page.waitForTimeout(1500);
await idle();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/30-retry-plan.png` });
r.planLoaded = await page.evaluate(() => {
  const m = window.__map;
  const ids = Object.keys(m.getStyle().sources).filter((k) => JSON.stringify(m.getStyle().sources[k].tiles ?? []).includes("PLAN.IGN"));
  return ids.map((k) => [k, m.getStyle().sources[k].tiles[0].slice(0, 40), m.isSourceLoaded(k)]);
});
r.tileErrors = await page.evaluate(() => window.__tileErrors);
await page.click(".layer-tile");
await page.waitForTimeout(2500);
r.thumbs = await page.evaluate(() => [...document.querySelectorAll(".layers img")].map((i) => i.complete && i.naturalWidth > 0));
await page.click(".layer-tile");
console.log(JSON.stringify(r, null, 1));
await browser.close();

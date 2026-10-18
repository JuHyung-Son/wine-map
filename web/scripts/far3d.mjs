// 3D far-distance probe: screenshots high-pitch views and reports which
// tiles failed or were never requested. CHROME=... node scripts/far3d.mjs
import { launch } from "./browser.mjs";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const failed = [];
page.on("response", (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, "")}`));
await page.goto("http://127.0.0.1:8090/?debug");
const idle = () =>
  page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
await idle();
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2500);
await idle();
const views = [
  { name: "36-far3d-vosne", center: [4.955, 47.165], zoom: 13, pitch: 75, bearing: -78 },
  { name: "37-far3d-cote", center: [4.85, 47.05], zoom: 11.5, pitch: 75, bearing: 20 },
  { name: "38-far3d-chablis", center: [3.8, 47.81], zoom: 12.5, pitch: 72, bearing: 0 },
];
const out = {};
for (const v of views) {
  failed.length = 0;
  await page.evaluate((v) => window.__map.jumpTo(v), v);
  await page.waitForTimeout(500);
  await idle().catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `../.tmp/shots/${v.name}.png` });
  out[v.name] = {
    failed: failed.slice(0, 8),
    nFailed: failed.length,
    ...(await page.evaluate(() => {
      const m = window.__map;
      const b = m.getBounds();
      return { bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((x) => +x.toFixed(2)) };
    })),
  };
}
console.log(JSON.stringify(out, null, 1));
await browser.close();

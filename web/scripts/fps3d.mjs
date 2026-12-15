// 3D frame-rate probe: CHROME=... node scripts/fps3d.mjs
import { launch } from "./browser.mjs";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
let terrainReqs = 0;
page.on("request", (r) => {
  if (r.url().includes("/tiles/france-terrain-unified/")) terrainReqs++;
});
await page.goto("http://127.0.0.1:8090/?debug");
const idle = () => page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
await idle();
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.19], zoom: 12.2 }));
await idle();
const fps = (ms, move) =>
  page.evaluate(
    ([ms, move]) =>
      new Promise((res) => {
        const m = window.__map;
        if (move) m.easeTo({ bearing: m.getBearing() + 40, duration: ms + 200 });
        let n = 0;
        const s = performance.now();
        const f = (t) => (++n, t - s < ms ? requestAnimationFrame(f) : res(Math.round((n * 1000) / (t - s))));
        requestAnimationFrame(f);
      }),
    [ms, move],
  );
const out = { still2d: await fps(1000, false), rotate2d: await fps(1500, true) };
await idle();
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2000);
await idle();
out.terrainReqs = terrainReqs;
out.still3d = await fps(1000, false);
out.rotate3d = await fps(1500, true);
await idle();
out.rotate3dAgain = await fps(1500, true);
out.terrainReqsAfter = terrainReqs;
console.log(JSON.stringify(out));
await browser.close();

// Frame rate with every overlay on (Burgundy, 2D and 3D) and in Bordeaux
// with the château markers: CHROME=... node scripts/fps-layers.mjs
import { launch } from "./browser.mjs";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:8090/?debug");
const idle = () => page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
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
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily
await page.click(".layer-tile");
for (const l of ["리외디 경계·이름", "토양 (지표 지질)", "하천·수면"]) await page.click(`.layer-card .check:has-text('${l}')`);
await page.click(".layer-tile");
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.17], zoom: 13.6 }));
await idle();
const out = { allLayers2d: await fps(1500, true) };
await idle();
await page.click(".terrain-ctrl button");
await page.waitForTimeout(2000);
await idle();
out.allLayers3d = await fps(1500, true);
await page.click(".terrain-ctrl button");
await page.waitForTimeout(1800);
await page.click(".region-seg button:has-text('보르도')");
await page.waitForTimeout(1800);
await idle();
out.bordeauxOverview = await fps(1500, true);
await page.evaluate(() => window.__map.jumpTo({ center: [-0.76, 45.2], zoom: 12.5 }));
await idle();
out.bordeauxClose = await fps(1500, true);
console.log(JSON.stringify(out));
await browser.close();

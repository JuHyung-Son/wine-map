// 3D map cost on a Retina-size desktop: frame, hover, basemap switch, rain and large boundary files.
//   CHROME=... node web/scripts/perf3d.mjs http://127.0.0.1:8090 [check,check]
// Compare two builds by running it against both servers, one after the other, on an otherwise idle machine.
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const only = process.argv[3]?.split(",");
const browser = await launch();
const out = {};

async function open(query, camera) {
  const context = await browser.newContext({ viewport: { width: 1354, height: 1152 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver(list => window.__long.push(...list.getEntries().map(e => e.duration))).observe({ entryTypes: ["longtask"] });
  });
  await page.goto(`${base}/?debug&lang=en&${query}`);
  await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"), null, { timeout: 45000 });
  if (camera) await page.evaluate(c => { window.__map.jumpTo(c); }, camera);
  await idle(page);
  return page;
}
const idle = async page => {
  await page.waitForTimeout(700);
  await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 45000 });
  await page.waitForTimeout(500);
};
/** Main-thread busy time, rendered frames and long tasks while `run` works. An evaluate() in `run` must not return the map: serializing it takes seconds. */
async function cost(page, run) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  await page.evaluate(() => {
    window.__long.length = 0;
    window.__renders = 0;
    window.__count = () => { window.__renders++; };
    window.__map.on("render", window.__count);
  });
  const before = await metrics(), start = performance.now();
  await run();
  const after = await metrics(), ms = performance.now() - start;
  const page_ = await page.evaluate(() => { window.__map.off("render", window.__count); return { renders: window.__renders, long: window.__long.map(Math.round) }; });
  await cdp.detach();
  return { ms: Math.round(ms), busyMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000), scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000), ...page_ };
}

const VOSNE = { center: [4.955, 47.165], zoom: 13.2, pitch: 65, bearing: -78 };
const checks = {
  /** Full frames, each finished by the GPU before the next one starts (a one-pixel read waits for it). */
  async frame() {
    const page = await open("region=burgundy&terrain=1", VOSNE);
    out.frame = await page.evaluate(() => {
      const map = window.__map, gl = map.getCanvas().getContext("webgl2"), pixel = new Uint8Array(4), bearing = map.getBearing();
      const turn = i => {
        map.jumpTo({ bearing: bearing + i * 0.05 });
        const start = performance.now();
        map.redraw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return performance.now() - start;
      };
      for (let i = 0; i < 20; i++) turn(i);
      const times = Array.from({ length: 120 }, (_, i) => turn(20 + i)).sort((a, b) => a - b);
      const { width, height } = map.getCanvas();
      return { canvas: [width, height], samples: gl.getParameter(gl.SAMPLES), medianMs: +times[60].toFixed(2), p95Ms: +times[114].toFixed(2) };
    });
    await page.close();
  },
  /** 120 mouse moves, once over ground without anything to highlight and once across the climats. */
  async hover() {
    const page = await open("region=burgundy&terrain=1", VOSNE);
    const sweep = async path => { for (let i = 0; i < 120; i++) { await page.mouse.move(...path(i)); await page.waitForTimeout(12); } };
    await page.mouse.move(700, 60);
    await page.waitForTimeout(300);
    out.hoverClimats = await cost(page, () => sweep(i => [300 + i * 6, 640 + 60 * Math.sin(i / 6)]));
    await page.evaluate(() => { window.__map.jumpTo({ center: [-122.95, 37.95], zoom: 9.6 }); });
    await idle(page);
    await page.mouse.move(300, 700);
    await page.waitForTimeout(300);
    out.hoverSea = await cost(page, () => sweep(i => [200 + i, 700 + (i % 7)]));
    await page.close();
  },
  /** From the click in the layer card to an idle map, there and back twice. The second round has everything cached. */
  async basemap() {
    const page = await open("region=burgundy&terrain=1", VOSNE);
    await page.locator(".layer-tile").click();
    for (const [name, label] of [["toAtlas", "Atlas"], ["toSatellite", "Satellite"], ["toAtlasAgain", "Atlas"], ["toSatelliteAgain", "Satellite"]]) {
      out[name] = await cost(page, async () => {
        await page.getByRole("radio", { name: label }).click({ force: true });
        await page.waitForFunction(atlas => {
          const map = window.__map, layer = map.getLayer("atlas-water");
          return atlas === (!!layer && map.getLayoutProperty("atlas-water", "visibility") !== "none");
        }, label === "Atlas", { polling: 50 });
        await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded(), null, { polling: 50, timeout: 45000 });
      });
      await idle(page);
    }
    await page.close();
  },
  /** Three seconds of a still camera in the rain of 2023-11-04. */
  async rain() {
    const page = await open("region=bordeaux&terrain=1&sun=2023-11-04-1000", { center: [-0.25, 44.87], zoom: 12.2, pitch: 62, bearing: 20 });
    await page.waitForFunction(() => window.__map.getLayer("weather-rain"), null, { timeout: 30000 });
    await page.waitForTimeout(3000);
    out.rain = await cost(page, () => page.waitForTimeout(3000));
    out.rain.fps = Math.round(out.rain.renders * 1000 / out.rain.ms);
    await page.close();
  },
  /** First visits to the places that need a boundary file of more than 1 MB. */
  async boundaries() {
    const page = await open("region=burgundy", { center: [10, 40], zoom: 5.5, pitch: 0 });
    for (const [name, center, zoom] of [["niederoesterreich", [15.9, 48.55], 12.6], ["burgenland", [16.7, 47.8], 12.6], ["bordeaux", [-0.6, 44.9], 9], ["tasmania", [146.6, -42], 7]]) {
      out[name] = await cost(page, async () => {
        await page.evaluate(c => { window.__map.jumpTo(c); }, { center, zoom });
        await idle(page);
      });
    }
    await page.close();
  },
};
for (const [name, check] of Object.entries(checks)) if (!only || only.includes(name)) await check();
await browser.close();
console.log(JSON.stringify(out, null, 1));

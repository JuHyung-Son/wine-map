// CHROME=... node web/scripts/wind.mjs http://127.0.0.1:8090 .tmp/wind
// Wind flow in the Weather panel. All weather answers are stubs.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? ".tmp/wind";
const browser = await launch();
const errors = [];
async function open(options, query) {
  const page = await browser.newPage(options);
  page.on("pageerror", e => errors.push(e.message));
  const state = { wind: [], speed: 45 };
  await page.route("**/api/weather?*", route => {
    const time = Array.from({ length: 72 }, (_, i) => Date.parse(new URL(route.request().url()).searchParams.get("date")) / 1000 - 86400 + i * 3600);
    const all = { temperature: 24, precipitation: 0, snowfall: 0, wind_speed: 45, wind_direction: 270, cloud_cover: 20, humidity: 60, weather_code: 1 };
    return route.fulfill({ json: { resolution: "hourly", timezone: "Australia/Sydney", time, source: time.map(() => "nasa"), ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, time.map(() => v)])) } });
  });
  await page.route("**/api/wind?*", route => {
    const q = new URL(route.request().url()).searchParams;
    state.wind.push(route.request().url());
    const points = q.get("cols") * q.get("rows"), start = Date.parse(q.get("date")) / 1000;
    const time = Array.from({ length: 24 }, (_, i) => start + i * 3600);
    return route.fulfill({ json: { time,
      speed: Array.from({ length: points }, () => time.map(() => state.speed)), direction: Array.from({ length: points }, (_, i) => time.map(() => 250 + i * 3)) } });
  });
  await page.goto(`${base}/?debug&${query}`);
  await page.waitForFunction(() => window.__map?.loaded(), null, { timeout: 60000 });
  return { page, state };
}
const idle = page => page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
const ink = page => page.evaluate(() => {
  const canvas = document.querySelector("canvas.wind-flow");
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  let painted = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 20) painted++;
  return painted;
});
const moving = page => page.evaluate(async () => {
  const canvas = document.querySelector("canvas.wind-flow");
  const before = canvas.toDataURL();
  await new Promise(resolve => setTimeout(resolve, 400));
  return canvas.toDataURL() !== before;
});
const painted = page => page.waitForFunction(() => {
  const canvas = document.querySelector("canvas.wind-flow");
  return canvas && canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 20);
}, null, { timeout: 15000 });

try {
  const cases = [["en", { width: 1220, height: 800 }], ["ko", { width: 900, height: 844 }], ["ja", { width: 900, height: 844 }]].map(async ([lang, viewport]) => {
    const { page, state } = await open({ viewport }, `lang=${lang}&region=hunter&sun=2023-02-13-1000`);
    const wind = page.locator(".sunlight-flow button");
    await wind.waitFor();
    assert.equal(state.wind.length, 0, "nothing is requested until switched on");
    await wind.click();
    await painted(page);
    assert.equal(await moving(page), true, "streamlines move in 2D");
    assert.ok(state.wind.every(url => { const q = new URL(url).searchParams; return q.get("cols") * q.get("rows") <= 24; }));
    await idle(page);
    await page.screenshot({ path: `${out}/${lang}-wind-2d.png` });

    // Playing through hours of one day needs no new grid.
    const requests = state.wind.length;
    await page.locator("#sunlight-slider").fill("660");
    await page.waitForTimeout(800);
    assert.equal(state.wind.length, requests);

    // Clicks and drags still reach the map.
    const [x, y] = [viewport.width / 4, 160];
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [x, y]), "maplibregl-canvas");
    const before = await page.evaluate(() => window.__map.getCenter().lng);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(before => window.__map.getCenter().lng !== before, before, { timeout: 5000 });

    await page.locator(".terrain-ctrl button").click();
    await page.waitForFunction(() => window.__map.getPitch() > 40 && !window.__map.isMoving());
    await painted(page);
    assert.equal(await moving(page), true, "streamlines move in 3D");
    await idle(page);
    await page.screenshot({ path: `${out}/${lang}-wind-3d.png` });
    await wind.click();
    await page.locator("canvas.wind-flow").waitFor({ state: "detached" });
    await page.locator(".terrain-ctrl button").click();
    await page.waitForFunction(() => window.__map.getPitch() === 0 && !window.__map.isMoving());

    // Reloading keeps the wind on; a season preset has no year, so no wind.
    await wind.click();
    await page.waitForURL("**sky=wind*");
    await page.reload();
    await painted(page);

    // A day without wind data yet says so instead of keeping the last wind.
    state.speed = null;
    await page.locator(".sunlight-day input").fill("2021-04-08");
    await page.locator(".sunlight-flow").getByText(/No wind data for this time yet|바람 자료는 아직 없습니다|風のデータはまだありません/).waitFor();
    await page.waitForFunction(() => {
      const canvas = document.querySelector("canvas.wind-flow");
      return canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.every((v, i) => i % 4 !== 3 || v <= 20);
    }, null, { timeout: 5000 });

    await page.locator(".sunlight-card input[type=radio]").first().check();
    await page.locator("canvas.wind-flow").waitFor({ state: "detached" });
    assert.equal(await wind.count(), 0);
    await page.close();
    console.log(lang, "passed");
  });

  const still = (async () => {
    const { page } = await open({ viewport: { width: 1220, height: 800 }, reducedMotion: "reduce" }, "lang=en&region=hunter&sun=2023-02-13-1000");
    await page.locator(".sunlight-flow button").click();
    await painted(page);
    assert.equal(await moving(page), false, "reduced motion shows still arrows");
    assert.ok(await ink(page) > 200);
    await page.screenshot({ path: `${out}/en-wind-still.png` });
    await page.close();
    console.log("reduced motion passed");
  })();
  await Promise.all([...cases, still]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

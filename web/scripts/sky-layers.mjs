// CHROME=... node web/scripts/sky-layers.mjs http://127.0.0.1:8090 .tmp/sky
// Wind flow and cyclone tracks in the sunlight panel. All weather answers are stubs.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? ".tmp/sky";
const browser = await launch();
const errors = [];
const day = Date.parse("2023-02-13T00:00:00Z") / 1000;
const storm = (id, name, lat, lon, wind) => ({ id, name, basin: "SP", provisional: false,
  time: lat.map((_, i) => day - 86400 + i * 21600), lat, lon, wind });
// Hunter Valley is near 151E, 33S.
const storms = [
  storm("near", "GABRIELLE", [-26, -27.5, -29, -30.5, -32, -33.5, -35, -36], [158, 157, 156, 155, 154, 154, 155, 157], [70, 85, 100, 100, 85, 70, 60, 50]),
  storm("dateline", "FARAWAY", [-15, -16, -17, -18, -19, -20, -21, -22], [176, 178, 179.5, -179, -177, -175, -173, -171], [40, 50, 65, 115, 140, 115, 65, 40]),
];

async function open(options, query) {
  const page = await browser.newPage(options);
  page.on("pageerror", e => errors.push(e.message));
  const state = { wind: [], seasons: [], storms, speed: 45 };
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
  await page.route("**/api/cyclones?*", route => {
    const season = Number(new URL(route.request().url()).searchParams.get("season"));
    state.seasons.push(season);
    return route.fulfill({ json: { season, updated: "2026-12-20", through: Date.parse("2026-12-16T18:00:00Z") / 1000, storms: season === 2023 ? state.storms : [] } });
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
  const cases = [["en", { width: 1220, height: 800 }], ["ko", { width: 390, height: 844 }], ["ja", { width: 390, height: 844 }]].map(async ([lang, viewport]) => {
    const { page, state } = await open({ viewport }, `lang=${lang}&region=hunter&sun=2023-02-13-1000`);
    const [wind, tracks] = [0, 1].map(i => page.locator(".sunlight-sky-toggles button").nth(i));
    await wind.waitFor();
    assert.deepEqual([state.wind.length, state.seasons.length], [0, 0], "nothing is requested until switched on");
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

    await tracks.click();
    await page.waitForFunction(() => window.__map.getLayer("cyclone-active"));
    await page.locator(".sunlight-tracks li").waitFor();
    assert.deepEqual(state.seasons, [2023], "a southern February belongs to that year's season");
    assert.match(await page.locator(".sunlight-tracks li").first().innerText(), /GABRIELLE/);
    await page.evaluate(() => window.__map.jumpTo({ center: [158, -28], zoom: 3.6 }));
    await idle(page);
    const drawn = () => page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["cyclone-now", "cyclone-active"] }).map(f => f.layer.id));
    await page.waitForFunction(() => /GABRIELLE/.test(document.querySelector(".sunlight-tracks li")?.textContent), null, { timeout: 5000 });
    const layers = await drawn();
    assert.ok(layers.includes("cyclone-now") && layers.includes("cyclone-active"));
    await page.screenshot({ path: `${out}/${lang}-tracks.png` });

    // Tracks survive a basemap switch.
    if (lang === "en") {
      await page.locator(".layer-tile").click();
      await page.locator(".layer-card .layer-group").first().getByRole("radio").last().click();
      await page.waitForFunction(() => window.__map.getLayer("hillshade") && window.__map.getLayer("cyclone-now"), null, { timeout: 20000 });
      await idle(page);
      assert.ok((await drawn()).includes("cyclone-now"));
      await page.screenshot({ path: `${out}/en-tracks-plan.png` });
      await page.locator(".layer-tile").click();
    }

    // Reloading keeps what was switched on.
    await page.waitForURL("**sky=cyclones*");
    await page.reload();
    await page.locator(".sunlight-tracks").waitFor({ timeout: 60000 });
    await page.waitForFunction(() => window.__map?.getLayer("cyclone-now"), null, { timeout: 30000 });

    // Picking a storm of the season moves the clock to its closest approach.
    await page.evaluate(() => window.__map.jumpTo({ center: [151.3, -32.8], zoom: 9 }));
    const chip = page.locator(".sunlight-tracks .sunlight-events button").first();
    await chip.waitFor();
    // Picking stops playback, so the hour stays.
    const play = page.locator(".sunlight-time button");
    await play.click();
    await chip.click();
    await page.waitForURL(/sun=2023-02-1[34]-/);
    const hour = await page.locator("#sunlight-slider").inputValue();
    await page.waitForTimeout(400);
    assert.equal(await page.locator("#sunlight-slider").inputValue(), hour);

    // Another season without storms says so.
    await page.locator(".sunlight-day input").fill("2021-04-08");
    await page.waitForFunction(() => /2021/.test(document.querySelector(".sunlight-tracks")?.textContent ?? ""));
    assert.equal(await page.locator(".sunlight-tracks li").count(), 0);
    assert.match(await page.locator(".sunlight-tracks").innerText(), /No storms nearby|태풍이 없습니다|台風はありません/);

    // A day without wind data yet says so instead of keeping the last wind.
    state.speed = null;
    await wind.click();
    await page.locator(".sunlight-sky").getByText(/No wind data for this time yet|바람 자료는 아직 없습니다|風のデータはまだありません/).waitFor();
    assert.equal(await ink(page), 0);
    await page.locator(".sunlight-toggle").click();
    await page.waitForFunction(() => !window.__map.getSource("cyclone-tracks") && !document.querySelector("canvas.wind-flow"));
    await page.close();
    console.log(lang, "passed");
  });

  const still = (async () => {
    const { page } = await open({ viewport: { width: 1220, height: 800 }, reducedMotion: "reduce" }, "lang=en&region=hunter&sun=2023-02-13-1000");
    await page.locator(".sunlight-sky-toggles button").first().click();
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

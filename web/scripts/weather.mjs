// CHROME=... node web/scripts/weather.mjs http://127.0.0.1:8090 .tmp/weather
// Weather comes from a stub, so no network is needed.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? ".tmp/weather";
const browser = await launch();
const errors = [];
const layer = "sunlight-hillshade";

// A source of null is a moment nobody has data for.
function hours(url, { source = "nasa", ...values }) {
  const date = new URL(url).searchParams.get("date");
  const daily = date <= "2001-01-01", start = Date.parse(date) / 1000;
  const time = daily ? [start] : Array.from({ length: 72 }, (_, i) => start - 86400 + i * 3600);
  const all = { temperature: 12, precipitation: 0, snowfall: 0, wind_speed: 8, wind_direction: 270, cloud_cover: 0, humidity: 60, weather_code: 0, ...values };
  return { resolution: daily ? "daily" : "hourly", timezone: "Europe/Paris", time, source: time.map(() => source),
    ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, time.map(() => source && v)])) };
}

async function open(options, query, values = {}) {
  const page = await browser.newPage(options);
  page.on("pageerror", e => errors.push(e.message));
  const state = { values, requests: [], fail: false, delay: 0 };
  await page.route("**/api/weather?*", async route => {
    state.requests.push(route.request().url());
    if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
    return state.fail ? route.fulfill({ status: 503, json: { error: "weather_busy" } })
      : route.fulfill({ json: hours(route.request().url(), state.values) });
  });
  await page.route("**/api/wind?*", route => {
    const q = new URL(route.request().url()).searchParams, start = Date.parse(q.get("date")) / 1000;
    const time = Array.from({ length: 24 }, (_, i) => start + i * 3600), all = v => Array.from({ length: q.get("cols") * q.get("rows") }, () => time.map(() => v));
    return route.fulfill({ json: { time, speed: all(20), direction: all(270) } });
  });
  await page.goto(`${base}/?debug&region=burgundy&${query}`);
  await page.waitForFunction(() => window.__map?.loaded(), null, { timeout: 60000 });
  return { page, state };
}
const idle = page => page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
const relief = page => page.evaluate(id => window.__map.getPaintProperty(id, "hillshade-exaggeration"), layer);
// Whether drops fall: rain asks for a new frame after every frame, a dry map rests once it is loaded.
const moving = async page => {
  await idle(page);
  await page.waitForTimeout(1200);
  return page.evaluate(async () => {
    let frames = 0;
    const count = () => { frames++; };
    window.__map.on("render", count);
    await new Promise(resolve => setTimeout(resolve, 600));
    window.__map.off("render", count);
    return frames > 5;
  });
};
const hasRain = page => page.evaluate(() => !!window.__map.getLayer("weather-rain"));

try {
  const rain = { precipitation: 6, cloud_cover: 100, weather_code: 63, wind_speed: 35 };
  const languages = [["en", { width: 1220, height: 800 }], ["ko", { width: 390, height: 844 }], ["ja", { width: 390, height: 844 }]].map(async ([lang, viewport]) => {
    const mobile = viewport.width <= 720;
    const tab = async i => { if (mobile) await page.getByRole("tab").nth(i).click(); };
    const { page, state } = await open({ viewport }, `lang=${lang}&sun=2021-04-08-1200`, { cloud_cover: 0 });
    const haze = page.locator(".weather-haze");
    await page.locator(".sunlight-weather").waitFor();
    await page.waitForFunction(id => !!window.__map.getLayer(id), layer);
    assert.equal(await page.evaluate(() => window.__map.getPitch()), 0, "weather works in 2D");
    assert.equal(await page.locator(".sunlight-fx, .sunlight-flow").count(), 0, "no switches for parts of the weather");
    assert.equal(await page.locator(".sunlight-day input").inputValue(), "2021-04-08");
    assert.equal(await moving(page), false, "calm and dry stays still");
    const clear = await relief(page);

    // Another day, other weather.
    state.values = rain;
    await page.locator(".sunlight-day input").fill("2003-08-12");
    await page.waitForURL("**sun=2003-08-12-1200*");
    await page.waitForFunction(() => /6\.0 mm/.test(document.querySelector(".sunlight-weather")?.textContent ?? ""));
    await page.waitForFunction(([id, clear]) => window.__map.getPaintProperty(id, "hillshade-exaggeration") < clear / 2, [layer, clear]);
    assert.equal(await moving(page), true, "rain falls");
    await idle(page);
    await page.screenshot({ path: `${out}/${lang}-2d-rain.png` });

    // The overlay lets clicks and drags through to the map.
    const [x, y] = [viewport.width / 4, 200];
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [x, y]), "maplibregl-canvas");
    // All chips share one row, so the card leaves room for the map.
    assert.equal(new Set(await page.locator(".sunlight-events button").evaluateAll(chips => chips.map(chip => chip.offsetTop))).size, 1);
    assert.equal(await page.locator(".sunlight-events").evaluate(row => row.scrollWidth <= row.clientWidth), true);
    const centre = () => page.evaluate(() => window.__map.getCenter().lng);
    const before = await centre();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(before => window.__map.getCenter().lng !== before, before, { timeout: 5000 });

    // 3D, with the separate Aspect layer untouched.
    await page.locator(".terrain-ctrl button").click();
    await page.waitForFunction(() => window.__map.getPitch() > 40 && !window.__map.isMoving());
    assert.equal(await moving(page), true, "rain falls in 3D");
    await idle(page);
    await page.screenshot({ path: `${out}/${lang}-3d-rain.png` });

    // Switching the weather off takes everything with it, and on brings everything back.
    await page.locator(".weather-pill").click();
    await haze.waitFor({ state: "detached" });
    assert.equal(await hasRain(page), false);
    assert.equal(await page.locator("canvas.wind-flow").count(), 0);
    await page.locator(".weather-pill").click();
    await haze.waitFor();
    await page.locator("canvas.wind-flow").waitFor();
    assert.equal(await hasRain(page), true);

    // Live, then back to a fixed day by moving the clock.
    await page.locator(".sunlight-live").click();
    await page.waitForURL("**sun=live*");
    await tab(1);
    await page.locator("#sunlight-slider").fill("600");
    await page.waitForURL(/sun=\d{4}-\d{2}-\d{2}-1000/);
    await tab(0);
    assert.equal(await page.locator(".sunlight-live").getAttribute("aria-pressed"), "false");

    // Season presets have no year, so no weather.
    await tab(1);
    await page.locator(".sunlight-card input[type=radio]").first().check();
    await haze.waitFor({ state: "detached" });
    assert.equal(await hasRain(page), false);
    await tab(0);
    assert.equal(await page.locator(".sunlight-weather").count(), 0);
    await page.waitForFunction(([id, clear]) => window.__map.getPaintProperty(id, "hillshade-exaggeration") > clear / 2, [layer, clear], { timeout: 5000 });

    state.fail = true;
    await page.locator(".sunlight-events button").first().click();
    await page.waitForFunction(() => document.querySelector(".sunlight-weather-note")?.textContent.match(/unavailable|없습니다|ません/));
    assert.equal(await haze.count(), 0);
    assert.ok(state.requests.every(url => /lat=-?\d+\.\d&lon=-?\d+\.\d&date=/.test(url)), "only a rounded position is sent");
    await page.close();
    console.log(lang, "passed");
  });

  // Without a link the panel opens on Live. A chosen season stays while the panel is closed, and Live comes back.
  const opening = [{ width: 1220, height: 800 }, { width: 390, height: 844 }].map(async viewport => {
    const { page } = await open({ viewport }, "lang=en", rain);
    const pill = page.locator(".weather-pill"), live = page.locator(".sunlight-live");
    const tab = async i => { if (viewport.width <= 720) await page.getByRole("tab").nth(i).click(); };
    const season = page.locator(".sunlight-card input[type=radio]").nth(1); // June 21
    const reopen = async () => {
      await pill.click();
      await page.locator(".sunlight-card").waitFor({ state: "detached" });
      await page.waitForFunction(() => !new URL(location.href).searchParams.has("sun"));
      await pill.click();
    };
    const isLive = async () => {
      await page.waitForURL("**sun=live*");
      await tab(0);
      assert.equal(await live.getAttribute("aria-pressed"), "true");
      await page.locator(".sunlight-weather").waitFor();
      await page.locator(".weather-haze").waitFor();
      assert.equal(await hasRain(page), true, "live rain falls");
    };
    await pill.click();
    await isLive();
    await reopen();
    await isLive();
    await tab(1);
    await season.check();
    await page.waitForURL("**sun=0621-*");
    await page.locator(".weather-haze").waitFor({ state: "detached" });
    await page.locator(".weather-pill-temp").waitFor(); // the pill stays in the present
    await reopen();
    await page.waitForURL("**sun=0621-*");
    await tab(1);
    assert.equal(await season.isChecked(), true);
    await tab(0);
    assert.equal(await live.getAttribute("aria-pressed"), "false");
    await live.click();
    await isLive();
    await page.close();
  });

  const effects = (async () => {
  const snow = await open({ viewport: { width: 1220, height: 800 } }, "lang=en&terrain=1&sun=2021-01-10-1200", { snowfall: 1.4, precipitation: 2, cloud_cover: 90, weather_code: 73, temperature: -2 });
  await snow.page.locator(".weather-haze").waitFor();
  await snow.page.locator(".layer-tile").click();
  await snow.page.getByRole("radio", { name: "Aspect" }).click();
  await snow.page.waitForFunction(id => window.__map.getLayer(id) && window.__map.getStyle().layers.some(l => /aspect/.test(l.id + l.source) && l.layout?.visibility !== "none"), layer);
  await idle(snow.page);
  await snow.page.screenshot({ path: `${out}/en-3d-snow-aspect.png` });
  await snow.page.close();

  const still = await open({ reducedMotion: "reduce" }, "lang=en&sun=2003-08-12-1200", rain);
  await still.page.locator(".weather-haze").waitFor();
  assert.equal(await moving(still.page), false, "reduced motion stays still");
  await still.page.close();

  // Panning to a neighbouring cell keeps the rain falling until the new weather arrives.
  const pan = await open({ viewport: { width: 1220, height: 800 } }, "lang=en&sun=2003-08-12-1200", rain);
  await pan.page.locator(".weather-haze").waitFor();
  assert.equal(await moving(pan.page), true);
  pan.state.delay = 1000;
  pan.state.values = { ...rain, precipitation: 3 };
  await pan.page.evaluate(() => { const c = window.__map.getCenter(); window.__map.jumpTo({ center: [c.lng + 0.3, c.lat] }); });
  await pan.page.waitForTimeout(700);
  assert.equal(await moving(pan.page), true, "rain goes on after a pan");
  await pan.page.waitForFunction(() => /3\.0 mm/.test(document.querySelector(".sunlight-weather").textContent));
  assert.equal(await moving(pan.page), true, "rain goes on after a pan");
  await pan.page.close();

  // A failed request is retried without user action.
  const retry = await browser.newPage();
  retry.on("pageerror", e => errors.push(e.message));
  await retry.clock.install();
  let up = false;
  await retry.route("**/api/weather?*", route => up ? route.fulfill({ json: hours(route.request().url(), rain) }) : route.fulfill({ status: 502, json: {} }));
  await retry.goto(`${base}/?debug&lang=en&region=burgundy&sun=2003-08-12-1200`);
  await retry.getByText("Weather is unavailable.").waitFor();
  up = true;
  await retry.clock.fastForward(61_000);
  await retry.locator(".sunlight-weather").waitFor();
  await retry.close();

  // Credit goes to whoever the hour came from.
  const desktop = { viewport: { width: 1220, height: 800 } };
  const { page: days, state: day } = await open(desktop, "lang=en&sun=2021-04-08-1200", rain);
  const credit = days.locator(".sunlight-weather .sunlight-credit");
  assert.equal(await credit.innerText(), "NASA POWER · CC BY 4.0");
  day.values = { ...rain, source: "met" };
  await days.locator(".sunlight-day input").fill("2021-04-20");
  await days.waitForFunction(() => document.querySelector(".sunlight-weather .sunlight-credit")?.innerText === "Data from MET Norway · CC BY 4.0");

  // A day nobody has data for yet says so and draws nothing.
  day.values = { source: null };
  await days.locator(".sunlight-day input").fill("2021-05-20");
  await days.getByText("No observations for this time yet.").waitFor();
  assert.equal(await days.locator(".weather-haze").count(), 0);
  assert.equal(await days.locator(".sunlight-weather").count(), 0);
  await days.screenshot({ path: `${out}/en-gap.png` });

  // Before 2001 a day has one value and no clock time.
  day.values = rain;
  await days.locator(".sunlight-day input").fill("1985-07-14");
  await days.getByText("Only daily averages and totals are available").waitFor();
  assert.match(await days.locator(".sunlight-weather-head").innerText(), /Jul 14$/);
  await days.locator(".weather-haze").waitFor();
  await days.screenshot({ path: `${out}/en-daily.png` });
  await days.close();

  // An embed that leaves 3D keeps its off switch.
  const embed = await open({ viewport: { width: 800, height: 600 } }, "lang=en&embed=1&terrain=1&sun=2003-08-12-1200", rain);
  await embed.page.waitForFunction(() => window.__map.getPitch() > 10 && !window.__map.isMoving());
  await embed.page.locator(".terrain-ctrl button").click();
  await embed.page.waitForFunction(() => window.__map.getPitch() === 0);
  await embed.page.locator(".weather-pill").click();
  await embed.page.locator(".weather-haze").waitFor({ state: "detached" });
  await embed.page.close();

  // With a detail sheet open on a phone, the whole card stays reachable.
  const sheet = await open({ viewport: { width: 390, height: 844 } }, "lang=en&kind=climat&id=romanee-conti&sun=2003-08-12-1200", rain);
  await sheet.page.locator(".app.with-panel .sunlight-card").waitFor();
  const card = await sheet.page.locator(".sunlight-card").boundingBox();
  assert.ok(card.y >= 60 && card.height >= 150, JSON.stringify(card));
  await sheet.page.screenshot({ path: `${out}/en-mobile-sheet.png` });
  await sheet.page.close();
  console.log("effects, panning, retry, credits, gap, daily, embed and sheet passed");
  })();
  await Promise.all([...languages, ...opening, effects]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

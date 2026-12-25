// CHROME=... node web/scripts/weather-sheet.mjs http://127.0.0.1:8090 [screenshot dir]
// On phones the weather card is a sheet along the bottom edge. Weather comes from a stub.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local server");
const shots = process.argv[3] ?? ".tmp/shots/weather-sheet";
await mkdir(shots, { recursive: true });
const LABELS = { fr: ["Météo", "Soleil"], it: ["Meteo", "Sole"], es: ["Tiempo", "Sol"], en: ["Weather", "Sunlight"], ja: ["天気", "日照"], ko: ["날씨", "태양광"] };
const WINE = "rgb(122, 22, 49)";
const browser = await launch();
const errors = [];

async function open(width, height, lang, query = "") {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
  page.on("pageerror", e => errors.push(`${lang} ${width}x${height}: ${e.message}`));
  await page.route("**/api/weather?*", route => {
    const start = Date.parse(new URL(route.request().url()).searchParams.get("date")) / 1000;
    const time = Array.from({ length: 72 }, (_, i) => start - 86400 + i * 3600);
    const all = { temperature: 12, precipitation: 0.8, snowfall: 0, wind_speed: 14, wind_direction: 270, cloud_cover: 80, humidity: 60, weather_code: 61, source: "met" };
    return route.fulfill({ json: { resolution: "hourly", timezone: "Europe/Paris", time,
      ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, time.map(() => v)])) } });
  });
  await page.goto(`${base}/?debug&region=burgundy&lang=${lang}${query}`);
  await page.waitForFunction(() => window.__map?.isStyleLoaded(), null, { timeout: 60000 });
  await page.locator(".weather-pill").waitFor();
  return page;
}
const settled = page => page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving()
  && document.getAnimations().every(a => a.playState !== "running"), null, { timeout: 60000 });
const sheet = page => page.locator(".sunlight-sheet");
const toggle = page => page.locator(".weather-pill");
const background = locator => locator.evaluate(el => getComputedStyle(el).backgroundColor);

async function layout(page, width, height, id) {
  await settled(page);
  const box = await sheet(page).boundingBox();
  assert.deepEqual([box.x, box.width, box.y + box.height], [0, width, height], `${id}: spans the bottom edge`);
  assert.ok(box.height <= 265, `${id}: ${box.height}px tall`);
  const problems = await page.evaluate(() => {
    const el = document.querySelector(".sunlight-sheet"), a = el.getBoundingClientRect(), found = [];
    if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) found.push(`content ${el.scrollWidth}x${el.scrollHeight} overflows ${el.clientWidth}x${el.clientHeight}`);
    for (const c of el.querySelectorAll(":not(.sunlight-events) > button, label, .sunlight-date, .sunlight-line, .sunlight-readout")) {
      const b = c.getBoundingClientRect();
      if (b.left < 0 || b.right > innerWidth) found.push(`${c.className || c.textContent} leaves the sheet`);
    }
    const rail = document.querySelector(".maplibregl-ctrl-bottom-right").getBoundingClientRect();
    if (rail.bottom > a.top + 0.5) found.push("toolbar under the sheet");
    const top = document.querySelector(".business-pill").getBoundingClientRect();
    if (rail.top < top.bottom) found.push(`toolbar reaches the top row: ${rail.top}`);
    return found;
  });
  assert.deepEqual(problems, [], id);
  return box;
}

async function languages(lang, width, height) {
  const id = `${lang}-${width}x${height}`;
  const page = await open(width, height, lang);
  await toggle(page).tap();
  const tabs = page.getByRole("tab");
  assert.deepEqual(await tabs.allTextContents(), LABELS[lang]);
  assert.equal(await page.locator(".sunlight-live").getAttribute("aria-pressed"), "true", "opens on Live");
  await page.locator(".sunlight-line").waitFor();
  assert.match(await page.locator(".sunlight-date > span").textContent(), /^\d{4}-\d\d-\d\d$/);
  assert.equal(await background(tabs.first()), WINE);
  // French, Italian and Spanish chip names are longer; their row scrolls sideways.
  if (["en", "ja", "ko"].includes(lang) && width >= 375)
    assert.ok(await page.locator(".sunlight-events").evaluate(row => row.scrollWidth <= row.clientWidth), `${id}: chips fit`);
  const box = await layout(page, width, height, `${id} weather`);
  await page.screenshot({ path: `${shots}/${id}-weather.png` });
  await tabs.nth(1).tap();
  assert.equal(await background(tabs.nth(1)), WINE);
  await page.locator(".sunlight-sheet input[type=radio]").nth(1).check();
  await page.locator("#sunlight-slider").fill("900");
  assert.equal((await layout(page, width, height, `${id} sun`)).height, box.height, "tabs share one height");
  await page.screenshot({ path: `${shots}/${id}-sun.png` });
  await page.locator("#sunlight-slider").fill("1380");
  await layout(page, width, height, `${id} night`);
  await tabs.first().tap();
  assert.match(await page.locator(".sunlight-date > span").textContent(), /\S/, "a season still shows a prompt");
  await layout(page, width, height, `${id} prompt`);
  await page.close();
  console.log(id, `${box.height}px, map ${Math.round((1 - box.height / height) * 100)}%`);
}

async function closing() {
  const page = await open(390, 844, "en");
  const centre = () => page.evaluate(() => window.__map.getCenter().lng);
  const pan = async () => {
    const before = await centre();
    await page.mouse.move(120, 300);
    await page.mouse.down();
    await page.mouse.move(200, 300, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(before => window.__map.getCenter().lng !== before && !window.__map.isMoving(), before);
  };
  const closed = async how => {
    await sheet(page).waitFor({ state: "detached" });
    assert.equal(await toggle(page).getAttribute("aria-pressed"), "false", how);
    assert.ok(await page.locator(".bottom-left").isVisible(), `${how}: layers button is back`);
  };
  await toggle(page).tap();
  await settled(page);
  await pan();
  assert.ok(await sheet(page).isVisible(), "panning keeps the sheet open");
  await page.locator(".sunlight-close").tap();
  await closed("×");
  await pan();

  await toggle(page).tap();
  await settled(page);
  await page.touchscreen.tap(60, 200);
  await closed("map tap");

  await page.goto(`${base}/?debug&region=burgundy&lang=en`);
  await page.waitForFunction(() => window.__map?.isStyleLoaded());
  await toggle(page).tap();
  await settled(page);
  const { y } = await sheet(page).boundingBox();
  const drag = async distance => {
    await page.mouse.move(195, y + 10);
    await page.mouse.down();
    await page.mouse.move(195, y + 10 + distance, { steps: 5 });
    await page.mouse.up();
  };
  await drag(30);
  assert.equal((await sheet(page).boundingBox()).y, y, "a short drag springs back");
  await drag(120);
  await closed("drag");
  await page.close();
  console.log("closing passed");
}

// An open detail sheet waits behind the weather and returns afterwards.
async function detail() {
  const page = await open(390, 844, "en", "&kind=climat&id=romanee-conti");
  await page.locator(".app.with-panel .place").waitFor();
  await toggle(page).tap();
  await layout(page, 390, 844, "detail");
  assert.equal(await page.locator(".place").isVisible(), false);
  await page.screenshot({ path: `${shots}/en-detail.png` });
  await page.locator(".sunlight-close").tap();
  await page.locator(".place").waitFor({ state: "visible" });
  await page.close();
  console.log("detail passed");
}

try {
  const jobs = [...Object.keys(LABELS).map(lang => () => languages(lang, 390, 844)),
    () => languages("fr", 320, 640), () => languages("en", 375, 553), closing, detail];
  await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = jobs.shift());) await job().catch(e => errors.push(e.message)); }));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
console.log("PASS weather sheet layout, tabs, closing and map access");

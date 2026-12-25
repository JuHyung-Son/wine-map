// CHROME=... node web/scripts/weather-pill.mjs http://127.0.0.1:8090 [screenshot dir]
// The weather pill shows the live temperature, stays clear of every other control and opens the weather card.
// On phones it opens a bottom sheet instead; weather-sheet.mjs checks that. Weather comes from a stub.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local server");
const shots = process.argv[3] ?? ".tmp/shots/weather-pill";
await mkdir(shots, { recursive: true });
const LABELS = { fr: "Météo", it: "Meteo", es: "Tiempo", en: "Weather", ja: "天気", ko: "날씨" };
const browser = await launch();
const failures = [];

/** Visible controls that an element covers, and whether it leaves the window. */
const covered = (page, selector) => page.evaluate(selector => {
  const own = document.querySelector(selector), a = own.getBoundingClientRect();
  const found = [...document.querySelectorAll(".maplibregl-ctrl, .search, .region-chips, .region-explore, .story-entry, .business-pill, .top-right > *, .weather-pill, .bottom-left > *, .mobile-legend, .place, .profile, .sunlight-card, .first-visit-hint")]
    .filter(el => el !== own && !own.contains(el) && el.checkVisibility({ visibilityProperty: true })).filter(el => {
      const b = el.getBoundingClientRect();
      return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    }).map(el => `${selector} covers ${el.className}`);
  if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) found.push(`${selector} leaves the viewport`);
  return found;
}, selector);

async function run([width, height, lang, { query = "", name = "", temperature = 9 } = {}]) {
  const id = `${width}x${height}-${lang}${name && `-${name}`}`, phone = width <= 720;
  const page = await browser.newPage({ viewport: { width, height } });
  const requests = [];
  page.on("pageerror", error => failures.push(`${id}: ${error.message}`));
  await page.route("**/api/weather?*", route => {
    requests.push(route.request().url());
    if (temperature === null) return route.fulfill({ status: 503, json: { error: "weather_busy" } });
    const start = Date.parse(new URL(route.request().url()).searchParams.get("date")) / 1000;
    const time = Array.from({ length: 72 }, (_, i) => start - 86400 + i * 3600);
    const all = { temperature, precipitation: 0, snowfall: 0, wind_speed: 8, wind_direction: 270, cloud_cover: 30, humidity: 60, weather_code: 2, source: "met" };
    return route.fulfill({ json: { resolution: "hourly", timezone: "Europe/Paris", time, ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k, time.map(() => v)])) } });
  });
  if (name === "profile") await page.route("**/api/profile?*", route => route.fulfill({ json: {
    length: 1000, segments: [], points: [0, 500, 1000].map((d, i) => ({ d, elev: 250 + i * 20, lon: 4.85 + i / 100, lat: 47.07 })),
  } }));
  try {
    await page.goto(`${base}/?debug&lang=${lang}${query.includes("region=") ? "" : "&region=burgundy"}${query}`);
    await page.waitForFunction(() => window.__map?.isStyleLoaded(), null, { timeout: 40000 });
    const pill = page.locator(".weather-pill"), embed = name === "embed";
    await pill.waitFor();
    if (!embed && !(name === "panel")) await page.locator(".region-chips, .region-explore").first().waitFor();
    const label = LABELS[lang], shown = temperature === null ? label : `${temperature}°C ${label}`;
    if (temperature === null) await page.waitForTimeout(1500);
    else await page.locator(".weather-pill-temp").waitFor();
    assert.equal((await pill.innerText()).replace(/\s+/g, " ").trim(), shown);
    assert.equal(await pill.getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator(".maplibregl-ctrl .weather-pill, .weather-ctrl, .sunlight-toggle").count(), 0, "no second button in the toolbar");
    const box = await pill.boundingBox();
    assert.equal(box.height, phone ? 33 : 38);
    if (!phone) assert.deepEqual([box.y, width - box.x - box.width], [embed ? 12 : 60, 14]);
    else if (!embed) {
      const winery = await page.locator(".business-pill").boundingBox(), region = await page.locator(".region-explore").boundingBox();
      assert.ok(region.x + region.width + 5 <= box.x && box.x + box.width + 5 <= winery.x, "between the region button and the winery pill");
      assert.ok(Math.abs(winery.y - box.y) <= 1 && Math.abs(region.y - box.y) <= 3, "all in one row");
      assert.equal(width - winery.x - winery.width, 10);
      const [seen, full] = await page.locator(".region-explore strong").evaluate(el => [el.clientWidth, el.scrollWidth]);
      if (name !== "long" && width >= 360) assert.ok(seen >= full, `region name is cut: ${seen} of ${full}px`);
    }
    if (name === "profile") {
      await page.evaluate(() => window.__map.jumpTo({ center: [4.86, 47.07], zoom: 13.4, pitch: 0, bearing: 0 }));
      await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded(), null, { timeout: 30000 });
      await page.locator(".profile-ctrl button").click();
      await page.locator(".profile-hint").waitFor();
      await page.mouse.click(width * 0.3, height * 0.3);
      await page.mouse.click(width * 0.7, height * 0.3);
      await page.locator(".profile-body svg").waitFor();
    }
    await page.waitForTimeout(500);
    const found = await covered(page, ".weather-pill");
    await page.screenshot({ path: `${shots}/${id}.png` });
    const before = requests.length;
    if (name === "") assert.ok(before <= 2, `${before} weather requests for one view`);

    await pill.click();
    await page.locator(".sunlight-card").waitFor();
    assert.equal(await pill.getAttribute("aria-expanded"), "true");
    assert.equal((await pill.innerText()).replace(/\s+/g, " ").trim(), shown, "opening keeps the temperature");
    assert.equal(await pill.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(107, 37, 55)");
    assert.equal(await page.locator(".sunlight-live").getAttribute("aria-pressed"), "true", "opens on Live");
    await page.waitForURL("**sun=live*");
    if (temperature !== null) await page.locator(".sunlight-weather").getByText(`${temperature}.0°C`).waitFor();
    await page.waitForTimeout(700);
    // The rain asks once for every region in view. The panel itself reuses the pill's answer, so no address comes twice.
    const opened = requests.slice(before);
    if (temperature !== null && !name) assert.equal(new Set(opened).size, opened.length, "the panel reuses the pill's weather");
    found.push(...await covered(page, ".sunlight-card"), ...await covered(page, ".weather-pill"));
    await page.screenshot({ path: `${shots}/${id}-open.png` });
    await pill.click();
    await page.locator(".sunlight-card").waitFor({ state: "detached" });
    console.log(id, JSON.stringify(box), found.join("; ") || "ok");
    failures.push(...found.map(problem => `${id}: ${problem}`));
  } catch (error) {
    failures.push(`${id}: ${error.message.split("\n").slice(0, 12).join(" ")}`);
    await page.screenshot({ path: `${shots}/${id}-failed.png` });
  } finally {
    await page.close();
  }
}

try {
  const cases = [
    ...Object.keys(LABELS).flatMap(lang => [360, 390, 430].map(width => [width, 844, lang])),
    ...["fr", "ja"].map(lang => [360, 844, lang, { name: "cold", temperature: -12 }]),
    ...["en", "ja"].map(lang => [360, 844, lang, { name: "long", query: "&region=margaret-river" }]),
    [390, 844, "ko", { name: "down", temperature: null }], [1280, 800, "ko", { name: "down", temperature: null }],
    ...[1440, 1280, 1241, 1240, 1100, 1001, 1000, 900, 721].map((width, i) => [width, 800, Object.keys(LABELS)[i % 6]]),
    [1280, 800, "ko"], [1280, 720, "fr"], [1366, 625, "en"],
    [1000, 800, "es", { name: "cold", temperature: -12 }], [1100, 800, "es", { name: "cold", temperature: -12 }],
    [1440, 900, "en", { name: "panel", query: "&kind=climat&id=romanee-conti" }], [390, 844, "en", { name: "sheet", query: "&kind=climat&id=romanee-conti" }],
    [1440, 900, "en", { name: "profile" }], [390, 844, "en", { name: "profile" }],
    [800, 600, "en", { name: "embed", query: "&embed=1&terrain=1" }], [390, 700, "en", { name: "embed", query: "&embed=1&terrain=1" }],
  ];
  await Promise.all(Array.from({ length: 5 }, async () => { for (let next; (next = cases.shift());) await run(next); }));
} finally {
  await browser.close();
}
assert.deepEqual(failures, []);
console.log("PASS weather pill text, place, clearance and toggle");

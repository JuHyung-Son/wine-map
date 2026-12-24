// CHROME=... node web/scripts/weather-rail.mjs http://127.0.0.1:8090 [screenshot dir]
// The weather button is one of the map toolbar's buttons, and its card opens beside the toolbar.
// On phones it opens a bottom sheet instead; weather-sheet.mjs checks that.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Use a local server");
const shots = process.argv[3] ?? ".tmp/shots/weather-rail";
await mkdir(shots, { recursive: true });
const LABELS = { en: "Weather", ko: "날씨", fr: "Météo" };
const browser = await launch();
const failures = [];

const box = (page, selector) => page.locator(selector).boundingBox();
/** Visible controls that the open card covers. */
const covered = page => page.evaluate(() => {
  const a = document.querySelector(".sunlight-card").getBoundingClientRect();
  const found = [...document.querySelectorAll(".maplibregl-ctrl, .search, .region-chips, .region-explore, .story-entry, .business-pill, .top-right, .bottom-left > *, .mobile-legend, .place, .profile")]
    .filter(el => el.checkVisibility({ visibilityProperty: true })).filter(el => {
      const b = el.getBoundingClientRect();
      return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    }).map(el => `card covers ${el.className}`);
  if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) found.push("card leaves the viewport");
  if (a.height < 150) found.push(`card is only ${a.height}px tall`);
  return found;
});

async function run([width, height, lang, query = "", name = ""]) {
  const id = `${width}x${height}-${lang}${name && `-${name}`}`;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on("pageerror", error => failures.push(`${id}: ${error.message}`));
  try {
    if (name === "profile") await page.route("**/api/profile?*", route => route.fulfill({ json: {
      length: 1000, segments: [], points: [0, 500, 1000].map((d, i) => ({ d, elev: 250 + i * 20, lon: 4.85 + i / 100, lat: 47.07 })),
    } }));
    await page.goto(`${base}/?debug&lang=${lang}${query}`);
    await page.waitForFunction(() => window.__map?.isStyleLoaded(), null, { timeout: 40000 });
    const button = page.locator(".weather-ctrl button");
    await button.waitFor();
    assert.equal(await button.getAttribute("aria-label"), LABELS[lang]);
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    const own = await box(page, ".weather-ctrl button");
    const size = width > 720 ? 38 : 36;
    assert.deepEqual([own.width, own.height], [size, size]);
    if (!name) {
      const above = await box(page, ".profile-ctrl button"), below = await box(page, ".terrain-ctrl button");
      assert.ok(above.y + above.height < own.y && own.y + own.height < below.y, "between the profile and 2D/3D buttons");
      assert.ok(own.y - above.y < 50 && below.y - own.y < 50, "directly beside both");
      assert.equal(own.x, below.x);
      const rail = await page.locator(".maplibregl-ctrl-bottom-right").boundingBox();
      const top = await page.locator(width > 720 ? ".top-right" : ".business-pill").boundingBox();
      assert.ok(rail.y >= top.y + top.height, `toolbar reaches the top row: ${rail.y}`);
    }
    if (name === "profile") {
      await page.evaluate(() => window.__map.jumpTo({ center: [4.86, 47.07], zoom: 13.4, pitch: 0, bearing: 0 }));
      await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded(), null, { timeout: 30000 });
      await page.locator(".profile-ctrl button").click();
      await page.locator(".profile-hint").waitFor();
      await page.mouse.click(width * 0.3, height * 0.3);
      await page.mouse.click(width * 0.7, height * 0.3);
      await page.locator(".profile-body svg").waitFor();
      Object.assign(own, await box(page, ".weather-ctrl button")); // phones lift the toolbar above the profile
    }
    if (width > 720) {
      await button.hover();
      const tip = await button.evaluate(el => { const s = getComputedStyle(el, "::after"); return [s.content, s.position, s.right]; });
      assert.equal(tip[0], `"${LABELS[lang]}"`);
      assert.equal(tip[2], "46px", "label sits left of the button");
      await page.screenshot({ path: `${shots}/${id}-tooltip.png` });
    }
    await button.click();
    await page.locator(".sunlight-card").waitFor();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    await page.mouse.move(width / 2, 5);
    const style = selector => page.locator(selector).evaluate(el => { const s = getComputedStyle(el); return [s.backgroundColor, s.color]; });
    assert.deepEqual(await style(".weather-ctrl button"), ["rgb(122, 22, 49)", "rgb(255, 255, 255)"]);
    const card = await box(page, ".sunlight-card");
    if (width > 720) {
      const gap = own.x - card.x - card.width;
      assert.ok(gap >= 6 && gap <= 12, `card is ${gap}px from the toolbar`);
    }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${shots}/${id}-card.png` });
    const found = await covered(page);
    console.log(id, JSON.stringify({ button: own, card }), found.join("; ") || "ok");
    failures.push(...found.map(problem => `${id}: ${problem}`));
    await button.click();
    await page.locator(".sunlight-card").waitFor({ state: "detached" });
  } catch (error) {
    failures.push(`${id}: ${error.message}`);
    await page.screenshot({ path: `${shots}/${id}-failed.png` });
  } finally {
    await page.close();
  }
}

try {
  const cases = [
    [1440, 900, "en"], [1440, 900, "ko"], [1280, 720, "fr"], [1366, 625, "en"], [900, 1100, "ko"], [900, 700, "en"], [390, 844, "ko"], [320, 640, "en"],
    [1440, 900, "en", "&kind=climat&id=romanee-conti", "panel"], [390, 844, "en", "&kind=climat&id=romanee-conti", "sheet"],
    [1440, 900, "en", "", "profile"], [1366, 768, "en", "", "profile"], [390, 844, "en", "", "profile"],
    [800, 600, "en", "&embed=1&terrain=1", "embed"],
  ];
  await Promise.all(Array.from({ length: 3 }, async () => { for (let next; (next = cases.shift());) await run(next); }));
} finally {
  await browser.close();
}
assert.deepEqual(failures, []);
console.log("PASS weather button order, size, label, active state and card clearance");

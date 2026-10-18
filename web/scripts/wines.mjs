// Producer <-> wine <-> place: search a wine, open its panel, walk to its
// place, producer and neighbours; a label naming a lieu-dit wine. With a
// Bordeaux content fixture (BX=1), a château's wines and a second-wine label.
// Usage: CHROME=... [BX=1] node scripts/wines.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !/geopf|\/ign\//.test(m.text()) && errors.push(`console: ${m.text()}`));
page.on("response", (r) => r.status() >= 400 && !/geopf|\/ign\//.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
await page.addInitScript(() => localStorage.setItem("winegis.guide.v1", "1"));
await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 });

const idle = () =>
  page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 100 });
const shot = async (name) => {
  await idle();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png` });
};
const search = async (q, pick) => {
  await page.fill(".search input", q);
  await page.waitForSelector(`#search-results :text("${pick}")`);
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
};
const picked = async () => {
  await idle();
  return page.evaluate(() => JSON.stringify([window.__map.getFilter("climat-pick"), window.__map.getLayer("ld-pick") ? window.__map.getFilter("ld-pick") : null]).slice(0, 200));
};
const r = {};

// 1. a wine by producer + name
await search("roumier amoureuses", "Les Amoureuses");
await page.waitForSelector(".place h3:has-text('어디서 나오나')");
r.wineTitle = await page.locator(".place h2").innerText();
r.wineSections = await page.locator(".place h3").allInnerTexts();
r.winePick = await picked();
await shot("50-wine-panel");

// 2. its place, then back to a wine of that place
await page.click(".place .facts .link");
await page.waitForSelector(".place h3:has-text('이 밭의 뀌베')");
r.placeTitle = await page.locator(".place h2").innerText();
await page.click(".place .cuvees .muted .link");
await page.waitForSelector(".place h3:has-text('어디서 나오나')");
r.backToWine = await page.locator(".place h2").innerText();

// 3. the producer, and one of its wines
await page.click(".place .story .link");
await page.waitForSelector(".place h3:has-text('뀌베')");
r.producerTitle = await page.locator(".place h2").innerText();
r.producerWines = await page.locator(".place .cuvees li").count();
await page.click(".place .cuvees li >> nth=0 >> .link");
await page.waitForSelector(".place h3:has-text('어디서 나오나')");
r.producerToWine = await page.locator(".place h2").innerText();
await page.click(".place-close");

// 4. a label naming a village lieu-dit: the wine, its lieu-dit outlined
await search("Joseph Drouhin Meursault En Luraule 2020", "En Luraule");
await page.waitForSelector(".place h3:has-text('어디서 나오나')");
r.labelWine = await page.locator(".place h2").innerText();
r.labelPlaces = await page.locator(".place .facts dd").allInnerTexts();
r.labelPick = await picked();
await shot("51-wine-lieudit");
await page.click(".place-close");

// 5. a blend: its vineyards and the other producers of each
await search("Domaine de la Romanée-Conti Corton Grand Cru", "Corton");
await page.waitForSelector(".place h3:has-text('어디서 나오나')");
r.blend = await page.locator(".place .facts dd").allInnerTexts();
r.blendSections = await page.locator(".place h3").allInnerTexts();
await page.click(".place-close");

if (process.env.BX) {
  // 6. Bordeaux (fixture): second-wine label -> wine panel -> château panel with its wines
  await search("Carruades de Lafite 2016", "Carruades de Lafite");
  await page.waitForSelector(".place h3:has-text('어디서 나오나')");
  r.bxWine = await page.locator(".place h2").innerText();
  r.bxBadge = await page.locator(".place .badge").first().innerText();
  r.bxRegion = await page.locator(".region-chips .chip.on").first().innerText().catch(() => "");
  await shot("52-bx-second-wine");
  await page.click(".place .facts dd:has-text('Château') .link");
  await page.waitForSelector(".place h3:has-text('뀌베')");
  r.chateauWines = await page.locator(".place .cuvees li").allInnerTexts();
  await shot("53-chateau-wines");
  await page.click(".place-close");
}

r.errors = errors;
console.log(JSON.stringify(r, null, 2));
await browser.close();
process.exit(errors.length ? 1 : 0);

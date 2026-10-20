// Content screens: climat sections, village card, grand cru tour, history,
// domaine layer and panel.
// Usage: CHROME=... node scripts/content.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !/geopf|\/ign\//.test(m.text()) && errors.push(`console: ${m.text()}`));
page.on("response", (r) => r.status() >= 400 && !/geopf|\/ign\//.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily

const idle = () =>
  page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 100 });
const shot = async (name) => {
  await idle();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png` });
};
const search = async (q, pick) => {
  await page.fill(".search input", q);
  // Enter takes the first entry: the label card's action or the top result
  await page.waitForSelector(`#search-results :text("${pick}")`);
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
};
const r = {};

// 1. climat panel: origin, owners, cuvées
await search("bonnes-mares", "Bonnes-Mares");
await page.waitForSelector(".place h3:has-text('이 밭의 뀌베')");
r.climatSections = await page.locator(".place h3").allInnerTexts();
r.trust = await page.locator(".place .trust").allInnerTexts();
r.sourceLinks = await page.locator(".place .sources a").count();
await shot("40-climat-content");

// 2. producer panel from a cuvée link, vineyards highlighted
await page.click(".place .cuvees .link:has-text('Roumier')");
await page.waitForSelector(".place h2:has-text('Roumier')");
await page.click(".action:has-text('밭 모두 강조')");
await page.waitForTimeout(400);
await idle();
r.pickFilter = await page.evaluate(() => JSON.stringify(window.__map.getFilter("climat-pick")).slice(0, 160));
r.producerCuvees = await page.locator(".place .cuvees li").count();
r.highlighted = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["climat-pick"] }).length);
await shot("41-producer-panel");
await page.click(".place-close");

// 3. village card
await search("vosne-romanee", "Vosne-Romanée");
await page.waitForSelector(".place h3:has-text('이 마을의 밭')");
r.villageSections = await page.locator(".place h3").allInnerTexts();
await shot("42-village-card");
await page.click(".action:has-text('AOC 상세')");
await page.waitForSelector(".place h3:has-text('위치')");
r.villageToDetail = true;
await page.click(".place-close");
await page.waitForTimeout(400);

// 4. tour
await page.click(".chip:has-text('그랑 크뤼 투어')");
await page.waitForSelector(".tour-card");
r.tour1 = await page.locator(".tour-card h4").innerText();
await page.click(".tour-card button:has-text('다음')");
await page.click(".tour-card button:has-text('다음')");
await page.waitForTimeout(1600);
r.tour3 = await page.locator(".tour-card h4").innerText();
r.tourHighlight = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["climat-pick"] }).length);
await shot("43-tour");
await page.click(".tour-card button:has-text('자세히')");
await page.waitForSelector(".place h2");
r.tourDetail = await page.locator(".place h2").innerText();
r.tourCardHiddenWithPanel = (await page.locator(".tour-card").count()) === 0;
await page.click(".place-close");

// 5. history
await page.waitForTimeout(400);
await page.click(".chip:has-text('역사')");
await page.waitForSelector(".history-card");
r.historyPoints = await page.locator(".tl-pt").count();
await page.locator(".tl-pt").nth(0).click();
await page.waitForTimeout(1600);
r.history1 = await page.locator(".history-card h4").innerText();
await shot("44-history");
await page.keyboard.press("Escape");
r.historyClosed = (await page.locator(".history-card").count()) === 0;

// 6. domaine layer and click on a marker
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.18], zoom: 12.5 }));
await page.click(".layer-tile");
await page.click(".layer-card .check:has-text('생산자 위치')");
await page.click(".layer-tile");
await idle();
r.domaineDots = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["domaine-dot"] }).length);
await shot("45-domaine-layer");
const roumier = await page.evaluate(async () => (await (await fetch("/api/producer/domaine-georges-roumier")).json()).lonlat);
const pt = await page.evaluate((c) => window.__map.project(c), roumier);
const box = await page.locator(".maplibregl-canvas").boundingBox();
await page.mouse.click(box.x + pt.x, box.y + pt.y);
await page.waitForSelector(".place h2:has-text('Roumier')", { timeout: 5000 }).catch(() => {});
r.markerOpens = await page.locator(".place h2").innerText().catch(() => "");

// 7. producer search
await page.click(".place-close").catch(() => {});
await search("ponsot", "Ponsot");
await page.waitForSelector(".place h2:has-text('Ponsot')");
r.searchProducer = true;

console.log(JSON.stringify({ ...r, errors }, null, 1));
await browser.close();

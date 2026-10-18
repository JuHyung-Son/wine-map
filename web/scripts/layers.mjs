// Layer card, lieux-dits, soil, rivers and the Bordeaux view.
// Usage: CHROME=... node scripts/layers.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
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
/** Click the map at a lon/lat. */
const clickAt = async (lon, lat) => {
  const p = await page.evaluate(([x, y]) => window.__map.project([x, y]), [lon, lat]);
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  await page.mouse.click(box.x + p.x, box.y + p.y);
};
const r = {};

// layer card: soil + lieux-dits + rivers over Vosne-Romanée
await page.evaluate(() => window.__map.jumpTo({ center: [4.953, 47.162], zoom: 14.6 }));
await page.click(".layer-tile");
await page.waitForSelector(".layer-card");
for (const l of ["리외디 경계·이름", "토양 (지표 지질)", "하천·수면"]) await page.locator(`.layer-card .check:has-text('${l}') input`).check();
r.slider = await page.locator(".layer-card input[type=range]").count();
await shot("21-layer-card");
r.soilLegend = await page.locator(".legends").innerText();
await page.click(".layer-tile"); // close
r.cardClosed = (await page.locator(".layer-card").count()) === 0;
r.layersVisible = await page.evaluate(() => ["ld-line", "geol-fill", "river-line"].map((id) => window.__map.getLayoutProperty(id, "visibility")));
r.ldRendered = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["ld-line"] }).length);
r.geolRendered = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["geol-fill"] }).length);

// a village-level lieu-dit: Aux Réas (search gives its box)
const ld = await page.evaluate(async () => (await (await fetch("/api/search?q=aux%20reas")).json()).results.find((x) => x.type === "lieudit"));
await page.evaluate((b) => window.__map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 200, duration: 0, maxZoom: 15.5 }), ld.bbox);
await idle();
// hover shows the soil too
const lt = await page.evaluate(async (id) => (await (await fetch(`/api/lieudit/${id}`)).json()).center, ld.id);
await clickAt(lt[0], lt[1]);
await page.waitForSelector(".place h2");
await page.waitForSelector(".share-list");
r.ldPanel = await page.locator(".place h2").textContent();
r.ldOverlap = (await page.locator(".place .share-list").first().innerText()).replace(/\n/g, " | ");
r.ldSections = await page.locator(".place h3").allInnerTexts();
const p = await page.evaluate(([x, y]) => window.__map.project([x, y]), lt);
const box = await page.locator(".maplibregl-canvas").boundingBox();
await page.mouse.move(box.x + p.x + 3, box.y + p.y + 3);
await page.waitForTimeout(300);
r.hover = (await page.locator(".hover-popup").innerText().catch(() => "")).replace(/\n/g, " | ");
await shot("22-lieudit-panel");

// a climat panel now has soil and lieux-dits
await page.fill('input[type="search"]', "Romanée-Conti");
await page.waitForSelector("#search-results button");
await page.keyboard.press("Enter");
await page.waitForSelector(".place h3:has-text('지표 지질')");
r.climatSections = await page.locator(".place h3").allInnerTexts();
await shot("23-climat-geology");

// Bordeaux: region switch, class filter, château panel
await page.click(".place-close");
await page.click(".region-seg button:has-text('보르도')");
await page.waitForTimeout(1600);
await idle();
r.bxChips = await page.locator(".region-chips .chip").allInnerTexts();
r.dots = await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["chateau-dot"] }).length);
r.terrainInBordeaux = await page.locator(".terrain-ctrl").isVisible();
r.bxLegend = await page.locator(".legends").innerText();
await shot("24-bordeaux");
await page.click(".region-chips .chip:has-text('1855 메독')");
await idle();
r.dotsMedoc = await page.evaluate(() => new Set(window.__map.queryRenderedFeatures({ layers: ["chateau-dot"] }).map((f) => f.properties.id)).size);
const lafite = await page.evaluate(async () => (await (await fetch("/api/bordeaux")).json()).chateaux.find((x) => x.name === "Château Lafite Rothschild").lonlat);
await page.evaluate((c) => window.__map.jumpTo({ center: c, zoom: 13 }), lafite);
await idle();
await clickAt(lafite[0], lafite[1]);
await page.waitForSelector(".place h2:has-text('Lafite')");
r.chPanel = await page.locator(".place h2").textContent();
r.chSections = await page.locator(".place h3").allInnerTexts();
await shot("25-chateau-panel");
// AOC panel from the château panel
await page.click(".action:has-text('소속 AOC')");
await page.waitForSelector(".place h2:text('Pauillac')");
r.bxPanel = await page.locator(".place h3").allInnerTexts();
await shot("26-bx-panel");
// back to Burgundy
await page.click(".place-close");
await page.click(".region-seg button:has-text('부르고뉴')");
await page.waitForTimeout(1600);
r.backChips = (await page.locator(".region-chips .chip").allInnerTexts()).slice(0, 3);
r.terrainBack = await page.locator(".terrain-ctrl").isVisible();

console.log(JSON.stringify({ ...r, errors }, null, 1));
await browser.close();

// Label reader and Korean search check. Usage: CHROME=... node scripts/label.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily

const r = {};
// a full label: card first, Enter opens its climat
await page.fill('input[type="search"]', "Gevrey-Chambertin 1er Cru Les Cazetiers 2019");
await page.waitForSelector(".label-card .label-go");
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/08-label.png` });
r.parts = await page.locator(".label-card .lp").allInnerTexts();
await page.keyboard.press("Enter");
await page.waitForSelector(".place h2:text('Les Cazetiers')");
r.picked = await page.locator(".place h2").textContent();

// village named after its grand cru
await page.fill('input[type="search"]', "Puligny-Montrachet");
await page.waitForSelector(".label-notes:has-text('Montrachet')");
r.villageNote = await page.locator(".label-notes").innerText();

// ambiguous climat name: candidates, no single match
await page.fill('input[type="search"]', "Charmes 2018");
await page.waitForSelector(".label-notes:has-text('여러 곳')");
r.charmes = await page.locator("#search-results .r-name").allInnerTexts();

// Korean, with a spelling variant
await page.fill('input[type="search"]', "로마네 꽁띠");
await page.waitForSelector("#search-results .r-name:has-text('Romanée-Conti')");
r.korean = (await page.locator("#search-results .r-name").first().innerText()).replace(/\n/g, " ");
await page.keyboard.press("Enter");
await page.waitForSelector(".place-ko");
r.ko = await page.locator(".place-ko").textContent();
await page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 100 });
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/09-korean.png` });

const settle = () => page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 100 });
const pickFilter = (layer) => page.evaluate((l) => JSON.stringify(window.__map.getFilter(l)?.[2]?.[1] ?? null), layer);

// village label + lieu-dit name
await page.fill('input[type="search"]', "Gevrey-Chambertin En Champs");
await page.waitForSelector(".label-card .lp-lieudit");
r.lieuditParts = await page.locator(".label-card .lp").allInnerTexts();
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelector('input[type="search"]').value === "En Champs");
await settle();
r.lieuditPick = await pickFilter("ld-pick");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/17-lieudit.png` });

// village label: the village and its lieux-dits
await page.fill('input[type="search"]', "Vosne-Romanée Rouge");
await page.waitForSelector(".label-card .label-lieux");
r.villageLieux = (await page.locator(".label-card .label-lieux").innerText()).slice(0, 60);
await page.keyboard.press("Enter");
await page.waitForSelector(".place h2:text('Vosne-Romanée')");
await settle();
r.villagePickCount = JSON.parse(await pickFilter("ld-pick")).length;
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/18-village-lieux.png` });

// Bordeaux château
await page.fill('input[type="search"]', "Château Lafite Rothschild Pauillac 2010");
await page.waitForSelector(".label-card .lp-chateau");
r.chateauParts = await page.locator(".label-card .lp").allInnerTexts();
r.chateauNote = await page.locator(".label-card .label-notes").innerText();
await page.keyboard.press("Enter");
await settle();
r.chateauCenter = await page.evaluate(() => window.__map.getCenter().toArray().map((v) => +v.toFixed(3)));
r.chateauPoint = await page.evaluate(() => window.__map.getSource("pick")._data?.features?.length ?? window.__map.querySourceFeatures("pick").length);
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/19-chateau.png` });

// Bordeaux appellation by its Korean name
await page.fill('input[type="search"]', "포이약");
await page.waitForSelector("#search-results .r-meta:has-text('보르도 AOC')");
r.bxResult = (await page.locator("#search-results li").first().innerText()).replace(/\n/g, " ");
await page.keyboard.press("Enter");
await settle();
r.bxPick = await pickFilter("bx-pick");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/20-bordeaux-aoc.png` });

console.log(JSON.stringify({ ...r, errors }, null, 1));
await browser.close();

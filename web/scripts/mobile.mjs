// Narrow-screen check: search, chips and the bottom-sheet place panel.
// Usage: CHROME=... node scripts/mobile.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily
await page.waitForFunction(() => window.__map?.loaded(), null, { timeout: 30000 });
await page.screenshot({ path: `${out}/m1-first.png` });
await page.fill('input[type="search"]', "musigny");
await page.waitForSelector("#search-results button");
await page.keyboard.press("Enter");
await page.waitForSelector(".place h2");
await page.waitForTimeout(2200);
await page.screenshot({ path: `${out}/m2-place.png` });
const sheet = await page.locator(".place").boundingBox();
console.log(JSON.stringify({ sheet, title: await page.locator(".place h2").textContent(), errors }));
await browser.close();

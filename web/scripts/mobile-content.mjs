// Phone layout of the content screens: tour card, history card, village sheet.
// Usage: CHROME=... node scripts/mobile-content.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => r.status() >= 400 && !/geopf|\/ign\//.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 });
const idle = () =>
  page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 30000, polling: 100 });
const box = (sel) => page.locator(sel).boundingBox();
const r = {};

await page.locator(".chip:has-text('그랑 크뤼 투어')").scrollIntoViewIfNeeded();
await page.tap(".chip:has-text('그랑 크뤼 투어')");
await page.waitForSelector(".tour-card");
await idle();
r.tourCard = await box(".tour-card");
r.tourNavVisible = await page.locator(".tour-card button:has-text('다음')").isVisible();
await page.screenshot({ path: `${out}/46-mobile-tour.png` });
await page.tap(".tour-card .place-close");

await page.locator(".chip:has-text('역사')").scrollIntoViewIfNeeded();
await page.tap(".chip:has-text('역사')");
await page.waitForSelector(".history-card");
await idle();
r.historyCard = await box(".history-card");
await page.screenshot({ path: `${out}/47-mobile-history.png` });

console.log(JSON.stringify({ ...r, errors }, null, 1));
await browser.close();

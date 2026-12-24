// Switching between 2D, 3D and the basemaps in the middle of something else, on a Retina screen.
//   CHROME=... node web/scripts/view-switch.mjs http://127.0.0.1:8090
import { launch } from "./browser.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:8090", browser = await launch(), VOSNE = { center: [4.955, 47.165], zoom: 13.2 };
let failed = 0;
const say = (ok, name, info) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, JSON.stringify(info)); };
async function open(query, camera) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 }), page = await context.newPage();
  await page.goto(`${base}/?debug&lang=en&${query}`);
  await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"));
  await page.evaluate(c => { window.__map.jumpTo(c); }, camera);
  await page.waitForTimeout(700);
  await page.waitForFunction(() => window.__map.loaded() && window.__map.areTilesLoaded(), null, { timeout: 20000 }).catch(() => {});
  return page;
}
const state = page => page.evaluate(() => ({ pitch: Math.round(window.__map.getPitch()), ratio: window.__map.getPixelRatio(), terrain: !!window.__map.getTerrain() }));
await Promise.all([
  (async () => { // tilt with the right button; 3D turns on during the drag
    const page = await open("region=burgundy", VOSNE);
    await page.mouse.move(600, 600); await page.mouse.down({ button: "right" });
    for (let i = 1; i <= 40; i++) { await page.mouse.move(600, 600 - i * 6); await page.waitForTimeout(25); }
    const during = await state(page);
    await page.mouse.up({ button: "right" }); await page.waitForTimeout(1500);
    const after = await state(page);
    say(during.pitch > 40 && after.terrain && after.ratio === 1.5, "tilt drag goes on through the switch to 3D", { during, after });
  })(),
  (async () => { // quick save in 3D, back to 2D while it waits for tiles
    const page = await open("region=burgundy&terrain=1", { ...VOSNE, pitch: 60 });
    await page.route(/arcgisonline/, async r => { await new Promise(f => setTimeout(f, 2500)); await r.continue().catch(() => {}); });
    await page.evaluate(() => { window.__map.jumpTo({ center: [4.80, 46.98] }); });
    const save = page.getByRole("button", { name: /save.*image|download/i }).first();
    const label = await save.getAttribute("aria-label"); await save.click(); await page.waitForTimeout(400);
    const during = await state(page);
    await page.evaluate(() => { document.querySelector(".terrain-ctrl button").click(); });
    await page.waitForTimeout(8000);
    const after = await state(page);
    say(during.ratio === 2 && !after.terrain && after.ratio === 2, "2D is sharp again after a quick save", { label, during, after });
  })(),
  (async () => { // parents hidden in the legend, switch, shown again
    const page = await open("region=barossa", { center: [138.95, -34.55], zoom: 10.4 });
    const opacity = () => page.evaluate(() => JSON.stringify(window.__map.getPaintProperty("barossa-boundary-outline", "line-opacity") ?? null));
    const start = await opacity(), box = page.getByRole("checkbox", { name: /hide parent/i });
    await box.check(); await page.waitForTimeout(300); const hidden = await opacity();
    await page.locator(".layer-tile").click(); await page.getByRole("radio", { name: "Atlas" }).click({ force: true }); await page.waitForTimeout(800);
    const still = await opacity();
    await page.locator(".layer-tile").click(); await page.waitForTimeout(300);
    await box.uncheck(); await page.waitForTimeout(400);
    const shown = await opacity();
    say(hidden === "0" && still === "0" && shown === start, "a boundary hidden in the legend comes back after a switch", { start, hidden, still, shown });
  })().catch(e => say(false, "legend", e.message.slice(0, 300))),
]);
await browser.close(); process.exit(failed ? 1 : 0);

// Terrain tools check: profile (from a climat and drawn), slope/aspect
// layers, comparison and village statistics.
// Usage: CHROME=... node scripts/terrain.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && !m.text().includes("geopf") && errors.push(m.text()));
page.on("response", (r) => r.status() >= 400 && !/geopf|\/ign\//.test(r.url()) && errors.push(`${r.status()} ${r.url()}`));
const idle = () =>
  page.waitForFunction(() => {
    const m = window.__map;
    return m && m.loaded() && m.areTilesLoaded() && !m.isMoving();
  }, null, { timeout: 60000, polling: 100 });

await page.goto(`${base}/?debug`);
await page.waitForSelector(".region-chips .chip");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 }); // map chunk loads lazily
await idle();
const r = {};
// type a query and take the first option (label match or name result)
const search = async (q) => {
  const resp = page.waitForResponse((x) => x.url().includes("/api/search"));
  await page.fill('input[type="search"]', q);
  await resp;
  await page.waitForTimeout(150);
  await page.keyboard.press("Enter");
  await page.waitForSelector(`.place h2:text-is("${q}")`);
};

// profile across Romanée-Conti from the place panel
await search("Romanée-Conti");
await page.click(".action:has-text('단면도')");
await page.waitForSelector(".profile-body svg");
await idle();
r.profileHead = await page.locator(".profile-head .muted").innerText();
r.segments = await page.locator(".pf-seg-label").allTextContents();
const svg = await page.locator(".profile-body svg").boundingBox();
await page.mouse.move(svg.x + svg.width * 0.45, svg.y + 60);
await page.waitForSelector(".pf-tip");
r.tip = await page.locator(".pf-tip").innerText();
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/10-profile.png` });
// clicking a band segment selects that climat
const tipClimat = r.tip.split(" · ")[2]?.replace(/\s*(그랑 크뤼|프르미에 크뤼|빌라주|레지오날)$/, "");
await page.mouse.click(svg.x + svg.width * 0.45, svg.y + 190 - 44 + 6 + 8);
await page.waitForSelector(`.place h2:text-is("${tipClimat}")`, { timeout: 5000 }).catch(() => {});
r.segPick = [tipClimat, await page.locator(".place h2").textContent()];

// draw a line by hand (Corton hill, west to east)
await page.click(".profile .icon-btn");
await page.click(".place-close");
await page.evaluate(() => window.__map.jumpTo({ center: [4.86, 47.07], zoom: 13.4, pitch: 0, bearing: 0 }));
await idle();
await page.click(".profile-ctrl button");
await page.waitForSelector(".profile-hint");
const map = await page.locator(".map").boundingBox();
const cy = map.y + map.height / 2;
await page.mouse.click(map.x + map.width * 0.3, cy);
await page.mouse.move(map.x + map.width * 0.55, cy);
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/11-drawing.png` });
await page.mouse.click(map.x + map.width * 0.75, cy);
await page.waitForSelector(".profile-body svg");
await idle();
r.drawnHead = await page.locator(".profile-head .muted").innerText();
await page.screenshot({ path: `${out}/12-profile-drawn.png` });
await page.click(".profile .icon-btn");

// slope and aspect layers
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.185], zoom: 13.2 }));
if (!(await page.locator(".layer-card").count())) await page.click(".layer-tile");
await page.click(".layer-group button:has-text('경사')");
await page.click(".layer-tile"); // close the layer card
await page.mouse.move(map.x + map.width / 2, cy);
await idle();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/13-slope.png` });
r.slopeLegend = await page.locator(".legend").innerText();
if (!(await page.locator(".layer-card").count())) await page.click(".layer-tile");
await page.click(".layer-group button:has-text('향')");
await page.click(".layer-tile"); // close the layer card
await page.mouse.move(map.x + map.width / 2, cy);
await idle();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/14-aspect.png` });
if (!(await page.locator(".layer-card").count())) await page.click(".layer-tile");
await page.click(".layer-group button:has-text('없음')");
await page.click(".layer-tile"); // close the layer card
await page.mouse.move(map.x + map.width / 2, cy);

// compare three climats
for (const q of ["Chambertin", "Clos de Vougeot", "Montrachet"]) {
  await search(q);
  await page.click(".action:has-text('비교에 추가')");
}
r.full = await page.locator(".action:has-text('비교')").last().innerText();
await page.click(".tray-go");
await page.waitForSelector(".compare table");
await idle();
r.compare = (await page.locator(".compare tbody tr").allInnerTexts()).slice(0, 4);
await page.screenshot({ path: `${out}/15-compare.png` });
await page.click(".compare .icon-btn");

// village statistics from the drawer
await page.click("button[aria-label='탐색 메뉴 열기']");
await page.click(".drawer-action");
await page.waitForSelector(".stats-table");
r.statsRows = await page.locator(".stats-table tbody tr:not(.stats-region)").count();
r.gevrey = await page.locator(".stats-table tr:has-text('Gevrey-Chambertin')").innerText();
await page.waitForTimeout(400); // drawer slide-out transition
await page.screenshot({ path: `${out}/16-stats.png` });

console.log(JSON.stringify({ ...r, errors }, null, 1));
await browser.close();

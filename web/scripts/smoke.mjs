// Browser smoke check: loads the app, waits for map tiles, selects climats
// (search, map click, tree), switches basemap and 3D, measures first-view
// time and frame rate, and saves screenshots. Usage:
//   CHROME=<chrome-headless-shell> node scripts/smoke.mjs [baseURL] [outDir]
import { launch } from "./browser.mjs";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
mkdirSync(out, { recursive: true });

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("console", (m) => {
  if ((m.type() === "error" || m.type() === "warning") && !m.text().includes("GPU stall")) errors.push(`${m.type()}: ${m.text()}`);
});
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
const failed = [];
page.on("requestfailed", (r) => {
  // tiles cancelled while the camera moves are expected
  if (r.failure()?.errorText !== "net::ERR_ABORTED") failed.push(`${r.url()} ${r.failure()?.errorText}`);
});
page.on("response", (r) => {
  if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
});

const idle = async (label) => {
  try {
    await page.waitForFunction(() => {
      const m = window.__map;
      return m && m.loaded() && m.areTilesLoaded() && !m.isMoving();
    }, null, { timeout: 60000, polling: 100 });
  } catch {
    await page.screenshot({ path: `${out}/timeout.png` });
    console.log(JSON.stringify({ timeout: label, errors, failed: failed.slice(0, 30) }, null, 2));
    await browser.close();
    process.exit(1);
  }
};

const fps = (ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const tick = (t) => {
          frames++;
          if (t - start < ms) requestAnimationFrame(tick);
          else resolve(Math.round((frames * 1000) / (t - start)));
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

const t0 = Date.now();
await page.goto(`${base}/?debug`, { waitUntil: "domcontentloaded" });
await idle("first view");
const firstView = Date.now() - t0;
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/01-overview-satellite.png` });
const chips = await page.locator(".region-chips .chip").allTextContents();

// Search and select Romanée-Conti.
await page.fill('input[type="search"]', "romanee conti");
await page.waitForSelector("#search-results button");
await page.keyboard.press("Enter");
await page.waitForSelector(".place h2:text('Romanée-Conti')");
await idle("romanee-conti");
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/02-romanee-conti-satellite.png` });

// Clicking the centre of the visible map (right of the panel) selects what is under it.
const box = await page.locator(".map").boundingBox();
const panelW = (await page.locator(".place").boundingBox()).width;
const cx = box.x + panelW + (box.width - panelW) / 2;
const cy = box.y + box.height / 2;
await page.mouse.move(cx - 40, cy);
await page.mouse.move(cx, cy);
await page.waitForTimeout(300);
const hover = await page.locator(".hover-popup").textContent().catch(() => null);
await page.mouse.click(cx, cy);
await page.waitForTimeout(400);
const clicked = await page.locator(".place h2").textContent();
const neighbours = await page.locator(".place .chips-list button").allTextContents();

// Collapse and reopen the panel.
await page.click(".place-toggle");
await page.waitForTimeout(400);
const collapsedX = (await page.locator(".place").boundingBox()).x;
await page.click(".place-toggle");
await page.waitForTimeout(400);

// Côte de Nuits overview, then 3D.
await page.evaluate(() => window.__map.jumpTo({ center: [4.955, 47.19], zoom: 12.2 }));
await idle("cote de nuits 2d");
await page.screenshot({ path: `${out}/03-cote-de-nuits-2d.png` });
await page.click(".place-close");
await page.click(".terrain-ctrl button");
await page.waitForTimeout(1900);
await idle("3d");
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/04-cote-de-nuits-3d.png` });
const pitch = await page.evaluate(() => window.__map.getPitch());
// frame rate while rotating in 3D (software GL here: a lower bound)
await page.evaluate(() => window.__map.easeTo({ bearing: window.__map.getBearing() + 40, duration: 2000 }));
const fps3d = await fps(1800);
await idle("rotate");

// Plan IGN basemap via the layer tile, still 3D.
await page.click(".layer-tile");
await page.waitForSelector(".layer-card");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/05a-layer-pop.png` });
await page.click(".layer-card .layer-group button:has-text('지도')");
await page.click(".layer-tile"); // close the layer card
await page.waitForTimeout(1500);
await idle("plan");
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/05-cote-de-nuits-3d-plan.png` });

// Back to 2D; tree: Côte de Beaune > Puligny > Montrachet.
await page.click(".terrain-ctrl button");
await page.waitForTimeout(1800);
await page.click("button[aria-label='탐색 메뉴 열기']");
await page.waitForTimeout(350);
await page.click(".region-name:text('코트 드 본')");
await page.click("button[aria-label='Puligny-Montrachet 펼치기']");
await page.screenshot({ path: `${out}/05b-drawer.png` });
await page.locator(".item", { hasText: /^Montrachet$/ }).first().click();
const drawerClosed = !(await page.locator(".drawer.open").count());
await page.waitForTimeout(1900);
await idle("montrachet");
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/06-montrachet-plan.png` });
const panel = await page.locator(".place").innerText();
await page.evaluate(() => window.__map.easeTo({ center: [4.7, 47.0], duration: 2000 }));
const fps2d = await fps(1800);

// Regional overview in plan mode.
await page.evaluate(() => window.__map.jumpTo({ center: [4.6, 47.2], zoom: 8.2, pitch: 0, bearing: 0 }));
await idle("overview plan");
await page.screenshot({ path: `${out}/07-overview-plan.png` });

console.log(JSON.stringify({ firstViewMs: firstView, chips, hover, clicked, neighbours, collapsedX, drawerClosed, pitch, fps2d, fps3d, panel: panel.slice(0, 200), errors, failed: failed.slice(0, 20) }, null, 2));
await browser.close();

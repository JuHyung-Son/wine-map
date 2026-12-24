// CHROME=... node web/scripts/business-pill.mjs http://127.0.0.1:8090 [screenshot dir]
// The /business pill keeps its label on one line, clear of every other map control.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = process.argv[3] ?? ".tmp/shots/business-pill";
const LABELS = {
  en: ["For Wineries & Importers", "For Wineries", "/business"],
  ko: ["와이너리 · 수입사", "와이너리 · 수입사", "/ko/business"],
  ja: ["ワイナリー・輸入元", "ワイナリー・輸入元", "/ja/business"],
};
// Long region names push the mobile region button to its widest.
const REGIONS = ["", "margaret-river", "chianti-classico"];
await mkdir(shots, { recursive: true });
const browser = await launch();
const failures = [];

async function check(lang, width, region) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const id = [lang, width, region].filter(Boolean).join("-");
  try {
    await page.goto(`${base}/?debug&lang=${lang}${region && `&region=${region}`}`);
    await page.waitForFunction(() => window.__map?.isStyleLoaded(), null, { timeout: 40000 });
    await page.locator(".region-chips, .region-explore").first().waitFor({ state: "attached" });
    const pill = page.locator(".business-pill");
    const narrow = width <= 720, [wide, short, href] = LABELS[lang];
    const found = await pill.evaluate((el) => {
      const a = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const controls = [...document.querySelectorAll("button, a, input, select, .search, .region-chips, .language-toggle, .maplibregl-ctrl")];
      return {
        box: [a.left, a.top, a.right, a.bottom].map(Math.round), viewport: innerWidth,
        lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
        region: Math.round(document.querySelector(".region-explore")?.getBoundingClientRect().right ?? 0),
        hits: controls.filter((c) => c !== el && c.checkVisibility({ visibilityProperty: true, opacityProperty: true })).filter((c) => {
          const b = c.getBoundingClientRect();
          return b.width && b.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        }).map((c) => `${c.tagName}.${c.className}`),
      };
    });
    console.log(id, JSON.stringify(found));
    if (!region) await page.waitForFunction(() => window.__map.areTilesLoaded(), null, { timeout: 15000 }).catch(() => console.log(id, "tiles still loading"));
    await page.screenshot({ path: `${shots}/${id}.png` });
    assert.equal(await pill.textContent(), narrow ? short : wide);
    assert.equal(await pill.getAttribute("href"), href);
    assert.equal(found.lines, 1, "label wraps");
    assert.ok(found.box[2] <= width && (narrow ? width - found.box[2] <= 12 : found.box[1] === 12), "pill leaves the top-right row");
    assert.deepEqual(found.hits, [], "pill overlaps map controls");
  } catch (error) {
    failures.push(`${id}: ${error.message}`);
  } finally {
    await page.close();
  }
}

try {
  const cases = Object.keys(LABELS).flatMap((lang) => [1440, 390].flatMap((width) => REGIONS.map((region) => [lang, width, region])));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next; (next = cases.shift());) await check(...next);
  }));
} finally {
  await browser.close();
}
assert.deepEqual(failures, []);
console.log("PASS business pill labels, links and clearance");

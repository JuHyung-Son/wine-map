// Hover in 3D over Puligny: sweep the cursor across climats and the gaps
// between them; only 1er/grand cru climats may get the white fill.
//   CHROME=... node scripts/hover.mjs [base]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + "/?debug");
await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 });
await page.evaluate(() => window.__map.jumpTo({ center: [4.741, 46.944], zoom: 14.6, pitch: 60, bearing: -78 }));
await page.waitForTimeout(2500);

const r = { moves: 0, fillIds: new Set(), outlineIds: new Set(), badFill: [] };
for (let y = 300; y <= 700; y += 40) {
  for (let x = 200; x <= 1160; x += 24) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(30);
    const s = await page.evaluate(() => {
      const m = window.__map;
      const f = m.getFilter("aoc-hover");
      const outline = f && f[2] !== "__none__" ? f[2] : null;
      // the fill is switched on per climat through feature-state
      const fill = outline && m.getFeatureState({ source: "climats", sourceLayer: "aoc", id: outline }).hover ? outline : null;
      return { fill, outline };
    });
    r.moves++;
    if (s.outline) r.outlineIds.add(s.outline);
    if (s.fill) r.fillIds.add(s.fill);
  }
}
// every filled id must be a vineyard-sized climat
const grades = await page.evaluate(async (ids) => {
  const idx = await (await fetch("/api/climats")).json();
  const by = new Map(idx.entries.map((e) => [e.id, e]));
  return ids.map((id) => [id, by.get(id)?.grade, by.get(id)?.kind]);
}, [...r.fillIds, ...r.outlineIds]);
const filled = new Set(r.fillIds);
for (const [id, g, k] of grades) if (filled.has(id) && (!["premier", "grand"].includes(g) || k === "aggregate")) r.badFill.push(id);
const outlineOnly = grades.filter(([id]) => !filled.has(id)).map(([id, g]) => `${id}(${g})`);
await page.screenshot({ path: new URL("../../.tmp/shots/54-hover-3d.png", import.meta.url).pathname });
await browser.close();
console.log(JSON.stringify({ moves: r.moves, filled: filled.size, outlineOnly, badFill: r.badFill, errors }, null, 1));
process.exit(r.badFill.length || errors.length ? 1 : 0);

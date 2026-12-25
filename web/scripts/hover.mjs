// Hover in 3D over Puligny: sweep the cursor across climats and the gaps
// between them; only 1er/grand cru climats may get the white fill, and the
// one outline with any opacity has to be that of the lit climat.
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

const entries = await page.evaluate(async () => {
  const { entries } = await (await fetch("/api/climats")).json();
  window.__ids = entries.map((e) => e.id);
  return entries.map(({ id, grade, kind }) => [id, { grade, kind }]);
});
const by = new Map(entries);
// Both highlights are switched on per climat through feature-state.
const lit = () => page.evaluate(() => {
  const on = (sourceLayer) => window.__ids.filter((id) => window.__map.getFeatureState({ source: "climats", sourceLayer, id }).hover);
  return { fill: on("aoc"), outline: on("outline") };
});
const drawn = () => page.evaluate(() => new Promise((resolve) => {
  const m = window.__map;
  m.once("render", () => resolve([...new Set(m.queryRenderedFeatures({ layers: ["aoc-hover"] })
    .filter((f) => f.layer.paint["line-opacity"] > 0).map((f) => f.properties.id))]));
  m.triggerRepaint();
}));

const r = { moves: 0, fillIds: new Set(), outlineIds: new Set(), badFill: [], stale: [], notDrawn: [] };
for (let y = 300; y <= 700; y += 40) {
  for (let x = 200; x <= 1160; x += 24) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(30);
    const s = await lit();
    r.moves++;
    // one climat at a time, and a fill only inside its own outline
    if (s.outline.length > 1 || s.fill.some((id) => id !== s.outline[0])) r.stale.push(s);
    for (const id of s.outline) {
      if (!r.outlineIds.has(id) && String(await drawn()) !== id) r.notDrawn.push(id);
      r.outlineIds.add(id);
    }
    for (const id of s.fill) r.fillIds.add(id);
  }
}
// every filled id must be a vineyard-sized climat
for (const id of r.fillIds) if (!["premier", "grand"].includes(by.get(id)?.grade) || by.get(id).kind === "aggregate") r.badFill.push(id);
const outlineOnly = [...r.outlineIds].filter((id) => !r.fillIds.has(id)).map((id) => `${id}(${by.get(id)?.grade})`);
await page.screenshot({ path: new URL("../../.tmp/shots/54-hover-3d.png", import.meta.url).pathname });
// Off the map nothing stays lit.
await page.evaluate(() => window.__map.getCanvas().dispatchEvent(new MouseEvent("mouseleave")));
const left = { ...await lit(), drawn: await drawn() };
await browser.close();
console.log(JSON.stringify({ moves: r.moves, filled: r.fillIds.size, outlined: r.outlineIds.size, outlineOnly, badFill: r.badFill, stale: r.stale, notDrawn: r.notDrawn, left, errors }, null, 1));
process.exit(!r.fillIds.size || !r.outlineIds.size || r.badFill.length || r.stale.length || r.notDrawn.length || Object.values(left).flat().length || errors.length ? 1 : 0);

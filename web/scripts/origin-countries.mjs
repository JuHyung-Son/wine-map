// Origin outlines of Portugal, Germany, Austria, Chile, Argentina and Italy:
// drawn and named before any selection, clickable, translated, and usable on a phone.
//   CHROME=… node web/scripts/origin-countries.mjs [baseURL] [shot dir] [region,region]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = process.argv[3] ?? ".tmp/shots";
mkdirSync(shots, { recursive: true });
// Region, the source of its finer units and a view where those units are drawn.
const ALL = [
  ["douro", "douro-subregions", [-7.55, 41.17, 10]], ["vinho-verde", "vinho-verde-subregions", [-8.4, 41.6, 10]],
  ["dao", "dao-subregions", [-7.9, 40.6, 10]], ["madeira"], ["portugal", "portugal-subregions", [-8.0, 38.6, 9.5]],
  ["mosel", "mosel-einzellagen", [7.05, 49.92, 13]], ["pfalz", "pfalz-einzellagen", [8.18, 49.42, 13]],
  ["rheinhessen", "rheinhessen-einzellagen", [8.34, 49.87, 13]], ["nahe", "nahe-einzellagen", [7.75, 49.8, 13]],
  ["ahr", "ahr-einzellagen", [7.1, 50.54, 13]], ["mittelrhein", "mittelrhein-einzellagen", [7.6, 50.22, 13]], ["germany"],
  ["wachau", "wachau-rieden", [15.42, 48.38, 13.5]], ["kamptal", "kamptal-rieden", [15.68, 48.48, 13.5]],
  ["kremstal", "kremstal-rieden", [15.6, 48.42, 13.5]], ["austria", "burgenland-rieden", [16.7, 47.8, 13.5]],
  ["montalcino"], ["bolgheri"], ["alto-adige", "alto-adige-uga", [11.27, 46.42, 12]], ["alto-adige", "alto-adige-vigna", [11.252, 46.387, 14]], ["valpolicella"],
  ["montepulciano"], ["soave"], ["conegliano-valdobbiadene"], ["franciacorta"],
  ["maipo", "maipo-areas", [-70.75, -33.7, 10]], ["colchagua", "colchagua-areas", [-71.3, -34.6, 10]], ["chile-wine", "chile-wine-areas", [-71.5, -35.4, 9.5]],
  ["uco-valley"], ["mendoza"], ["argentina-wine"],
];
const only = process.argv[4]?.split(",");
const regions = ALL.filter(([id]) => !only || only.includes(id));
const browser = await launch();
const errors = [];
const watch = page => {
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.url().includes("/data/") && r.status() >= 400) errors.push(r.status() + " " + r.url()); });
};
const ready = page => page.waitForFunction(() => window.__map?.getSource("regions") && !window.__map.isMoving());
/** Names drawn from one map source; `<region>-boundary` for the outlines, the file name for the finer units. */
const drawn = (page, sources, types) => page.evaluate(([sources, types]) =>
  [...new Set(window.__map.queryRenderedFeatures().filter(f => sources.includes(f.source) && types.includes(f.layer.type)).map(f => f.properties.name))], [sources, types]);
const AREA = ["fill", "line"], LABEL = ["symbol"];
const wait = async (page, sources, types) => {
  for (let i = 0; i < 120; i++) {
    const names = await drawn(page, sources, types);
    if (names.length) return names;
    await page.waitForTimeout(250);
  }
  throw new Error(`no ${types} drawn from ${sources}`);
};

try {
  for (const [id, units, view] of regions) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    watch(page);
    await page.goto(`${base}/?debug&lang=ko&region=${id}`);
    await ready(page);
    // "regions" carries the name of each region. Close up, the finer units take over from the region outline.
    const own = [id + "-boundary", units].filter(Boolean);
    const names = [...await wait(page, own, AREA), ...await wait(page, [...own, "regions"], LABEL)];
    assert.ok(names.every(Boolean), id + " has unnamed features");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/${id}.png` });
    let n = 0;
    if (units) {
      await page.evaluate(([lng, lat, zoom]) => window.__map.jumpTo({ center: [lng, lat], zoom }), view);
      await wait(page, [units], AREA);
      n = (await wait(page, [units], LABEL)).length;
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${shots}/${id}-units.png` });
    }
    console.log(id, "ok", names.length, n);
    await page.close();
  }

  for (const [lang, id] of [["en", "portugal"], ["ja", "mosel"], ["en", "wachau"], ["ja", "maipo"], ["en", "alto-adige"], ["ja", "mendoza"]]) {
    if (only && !only.includes(id)) continue;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    watch(page);
    await page.goto(`${base}/?debug&lang=${lang}&region=${id}`);
    await ready(page);
    await wait(page, [id + "-boundary", ALL.find(r => r[0] === id)[1]], AREA);
    const text = await page.evaluate(() => document.body.innerText);
    assert.ok(!/[가-힣]/.test(text.replaceAll("한국어", "")), `${id} ${lang}: Korean left in ` + text.match(/.*[가-힣].*/)?.[0]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + " overflows on a phone");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/${id}-mobile-${lang}.png` });
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

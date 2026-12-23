// Austria: basemap.at imagery with the shared overview beyond the border, and Rieden outside the
// bundled catalogue that open from the map, the search box and a link, loading one file per state.
//   CHROME=… node web/scripts/austria.mjs [baseURL] [shot dir] [check,check]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = process.argv[3] ?? ".tmp/shots";
const only = process.argv[4]?.split(",");
mkdirSync(shots, { recursive: true });
const browser = await launch();

const open = async query => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const seen = { files: [], tiles: new Map(), errors: [] };
  page.on("pageerror", e => seen.errors.push(e.message));
  page.on("response", r => {
    const file = r.url().match(/assets\/(burgenland|niederoesterreich)-/)?.[1], tile = r.url().match(/\/ign\/maps\/([^/]+)\//)?.[1];
    if (file) seen.files.push(file);
    if (tile && r.ok()) seen.tiles.set(tile, (seen.tiles.get(tile) ?? 0) + 1);
  });
  await page.goto(`${base}/?debug&${query}`);
  await page.waitForFunction(() => window.__map?.getSource("regions") && !window.__map.isMoving());
  return { page, seen };
};
const settle = page => page.waitForFunction(() => { const m = window.__map; return m.loaded() && m.areTilesLoaded() && !m.isMoving(); }, null, { timeout: 45000 }).then(() => page.waitForTimeout(700));
const view = async (page, options) => { await page.evaluate(o => window.__map.jumpTo(o), options); await settle(page); };
const shot = (page, name) => page.screenshot({ path: `${shots}/${name}.png` });
const outlined = page => page.evaluate(async () => (await window.__map.getSource("selection-area").getData()).features.map(f => f.properties.id));
const opened = async (page, id, name, before = []) => {
  await page.locator("h2", { hasText: name }).first().waitFor();
  // Earlier selections stay outlined (kept highlights); nothing else may be.
  const want = [...before, id].sort();
  let ids = [];
  for (let i = 0; i < 60; i++) {
    ids = [...new Set(await outlined(page))].sort();
    if (ids.join() === want.join()) return;
    await page.waitForTimeout(250);
  }
  assert.deepEqual(ids, want);
};
/** Clicks where the map draws this Riede and nothing smaller on top of it. */
const clickRiede = async (page, id) => {
  const at = await page.evaluate(id => {
    const m = window.__map, { width, height } = m.getCanvas().getBoundingClientRect();
    const layers = m.getStyle().layers.filter(l => /-geography-(fill|label)$/.test(l.id)).map(l => l.id);
    for (let y = height / 2 - 160; y < height / 2 + 160; y += 8) for (let x = width / 2 - 200; x < width / 2 + 200; x += 8) {
      const hits = m.queryRenderedFeatures([x, y], { layers });
      if (hits.length && hits.every(f => f.properties.id === id)) return [x, y];
    }
  }, id);
  assert.ok(at, id + " is not drawn");
  await page.mouse.click(...at);
};

const checks = {
  async imagery() {
    const { page, seen } = await open("lang=en&region=austria");
    for (const [name, center, zoom, pitch] of [["wachau", [15.42, 48.38], 14, 0], ["wachau-wide", [15.42, 48.38], 12, 0], ["steiermark", [15.5, 46.7], 14, 0], ["steiermark-border", [15.52, 46.66], 12, 0], ["wachau-tilted", [15.42, 48.385], 14, 60]]) {
      await view(page, { center, zoom, pitch });
      await shot(page, "imagery-" + name);
    }
    assert.ok(seen.tiles.get("at-imagery") > 20, "basemap.at tiles did not load");
    const source = await page.evaluate(() => window.__map.getSource("austria-imagery").serialize());
    assert.match(source.attribution, /basemap\.at.*CC BY 4\.0/);
    return { page, seen };
  },
  async click() {
    const { page, seen } = await open("lang=en&region=austria");
    assert.deepEqual(seen.files, []);
    const before = [];
    for (const [id, name, center, file] of [
      ["at-ried-18014-steinberg", "Steinberg (Untermarkersdorf)", [16.1243, 48.6846], "niederoesterreich"],
      ["at-ried-b320210900", "Lüss", [16.8212, 47.834], "burgenland"],
    ]) {
      await view(page, { center, zoom: 14 });
      await clickRiede(page, id);
      await opened(page, id, name, before);
      before.push(id);
      assert.equal(seen.files.at(-1), file);
      await settle(page);
      await shot(page, "click-" + file);
    }
    assert.deepEqual(seen.files, ["niederoesterreich", "burgenland"]);
    return { page, seen };
  },
  async search() {
    const { page, seen } = await open("lang=en");
    const search = page.getByRole("combobox").first(), before = [];
    for (const [query, id, file] of [["Drei Viertler", "at-ried-10127-drei-viertler", "niederoesterreich"], ["Blumenstängl", "at-ried-b300010200", "burgenland"]]) {
      await search.fill(query);
      const option = page.getByRole("option").filter({ hasText: query }).first();
      await option.waitFor();
      await shot(page, `search-${file}-results`);
      await option.click();
      await opened(page, id, query, before);
      before.push(id);
      await page.waitForFunction(() => window.__map.getZoom() > 12);
      await settle(page);
      await shot(page, "search-" + file);
    }
    assert.deepEqual(seen.files, ["niederoesterreich", "burgenland"]);
    return { page, seen };
  },
  async link() {
    const { page, seen } = await open("lang=ko&region=austria&focus=at-ried-b300010200");
    await opened(page, "at-ried-b300010200", "Blumenstängl");
    return { page, seen };
  },
  async bundled() {
    const { page, seen } = await open("lang=en&region=wachau");
    await view(page, { center: [15.5016, 48.4088], zoom: 14 });
    await clickRiede(page, "at-ried-12105-frauengaerten");
    await opened(page, "at-ried-12105-frauengaerten", "Frauengärten");
    await settle(page);
    await shot(page, "click-wachau");
    assert.deepEqual(seen.files, [], "a Wachau Riede needs no extra file");
    return { page, seen };
  },
};

try {
  for (const [name, check] of Object.entries(checks)) {
    if (only && !only.includes(name)) continue;
    const { page, seen } = await check();
    assert.deepEqual(seen.errors, [], name);
    console.log(name, "ok", JSON.stringify({ files: seen.files, tiles: Object.fromEntries(seen.tiles) }));
    await page.close();
  }
} finally {
  await browser.close();
}

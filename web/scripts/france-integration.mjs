// Run against a local server with both the France archive and the verified content.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8090");
assert.equal(base.hostname, "127.0.0.1");
const out = ".tmp/shots/france-integration";
await mkdir(out, { recursive: true });
const data = await fetch(new URL("/api/france", base)).then(r => { assert.ok(r.ok); return r.json(); });
const byId = new Map(data.regions.flatMap(r => r.entries.map(e => [e.id, e])));
assert.equal(data.regions.length, 10);
assert.equal(byId.size, 183);
assert.equal([...byId.values()].filter(e => e.bbox).length, 174);
for (const id of ["bergerac", "cotes-de-bergerac", "fronton", "gaillac", "gaillac-premieres-cotes", "rivesaltes", "muscat-de-rivesaltes"]) {
  const entry = byId.get(id);
  assert.ok(entry?.center && entry.bbox && entry.boundary_rows > 0, id);
}
const alsace = data.regions.find(r => r.id === "alsace");
const gc = alsace.entries.find(e => e.name === "Alsace Grand Cru Schlossberg");
assert.ok(gc.center && gc.bbox);
assert.equal(byId.get("cassis").bbox, undefined);
const languages = [
  ["ko", "알자스", "보르도", "경계 미제공"],
  ["en", "Alsace", "Bordeaux", "Boundary unavailable"],
  ["ja", "アルザス", "ボルドー", "境界情報なし"],
].filter(([lang]) => !process.env.FRANCE_TEST_LANG || process.env.FRANCE_TEST_LANG === lang);
assert.ok(languages.length > 0, "FRANCE_TEST_LANG must be ko, en or ja");

const browser = await launch();
try {
  for (const [lang, alsaceName, bordeauxName, missing] of languages) {
    for (const mobile of [false, true]) {
      const basemap = mobile ? "plan" : "satellite";
      const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1,
      });
      await context.addInitScript(base => { if (!localStorage.getItem("winegis.basemap")) localStorage.setItem("winegis.basemap", base); }, basemap);
      const page = await context.newPage();
      const errors = [], requests = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("requestfinished", request => {
        if (new URL(request.url()).pathname.match(/^\/tiles\/france\/\d/)) requests.push(request);
      });
      const idle = () => page.waitForFunction(() => {
        const map = window.__map;
        return map?.loaded() && map.areTilesLoaded() && !map.isMoving();
      }, null, { timeout: 90000 });
      const nav = async name => {
        if (mobile) await page.locator("button.region-explore").click();
        await page.getByRole("radio", { name, exact: true }).click();
        if (mobile) await page.keyboard.press("Escape");
      };
      const selectSearch = async (query, re) => {
        await page.locator(".search input").fill(query);
        await page.locator("#search-results").getByRole("button", { name: re }).first().click();
      };
      await page.goto(new URL(`/?debug&region=burgundy&lang=${lang}`, base).href);
      await page.waitForFunction(() => !!window.__map?.getLayer("france-fill"));
      const colors = await page.evaluate(() => JSON.stringify(window.__map.getPaintProperty("france-fill", "fill-color")));
      assert.match(colors, /#887852/); // subdued reference areas in detailed Alsace
      assert.match(colors, /#f3cd7a/); // only features carrying grand_cru
      await page.evaluate(center => window.__map.jumpTo({ center, zoom: 7.2 }), [7.47, 48.5]);
      await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ["france-overview-label"] }).some(f => f.properties.region === "alsace" || f.properties.id === "alsace"));
      await page.evaluate(center => window.__map.jumpTo({ center, zoom: 13.2 }), gc.center);
      await page.waitForFunction(id => {
        const m = window.__map;
        return m.queryRenderedFeatures({ layers: ["france-fill"] }).some(f => f.properties.id === id && f.properties.grand_cru === true) &&
          m.queryRenderedFeatures({ layers: ["france-label"] }).some(f => f.properties.id === id);
      }, gc.id);
      const canvas = page.locator(".maplibregl-canvas");
      const px = await page.evaluate(center => { const p = window.__map.project(center); return { x: p.x, y: p.y }; }, gc.center);
      await canvas.click({ position: px });
      const place = page.locator(".place");
      await place.getByRole("heading", { name: gc.name, exact: true }).waitFor();
      await place.locator('.sources a').filter({ hasText: "INAO" }).waitFor();
      const wine = place.locator(".cuvees button").filter({ hasText: "Sainte Catherine" });
      await wine.first().click();
      await place.locator("h2").filter({ hasText: "Sainte Catherine" }).waitFor();
      await place.locator(".facts button").filter({ hasText: gc.name }).first().click();
      await place.getByRole("heading", { name: gc.name, exact: true }).waitFor();
      await page.locator(".place-close").click();

      // This catalogue-only place opens, but never invents a zoom target or pick.
      await selectSearch("Cassis", /^Cassis\b/);
      await place.getByRole("heading", { name: "Cassis", exact: true }).waitFor();
      await place.getByText(missing, { exact: true }).waitFor();
      assert.equal(await place.locator(".actions").count(), 0);
      await page.waitForFunction(() => {
        const map = window.__map;
        return !map.isMoving() && ["france-pick-fill", "france-pick-line"].every(id => map.queryRenderedFeatures({ layers: [id] }).length === 0);
      });
      await page.locator(".place-close").click();
      await nav(bordeauxName);
      await idle();
      assert.equal(await page.locator("html").getAttribute("lang"), lang);
      assert.equal(await page.evaluate(() => localStorage.getItem("winegis.basemap")), basemap);
      if (mobile) {
        await page.evaluate(() => window.__map.jumpTo({ center: [2.64, 42.85], zoom: 10 }));
        await page.waitForFunction(() => {
          const visible = window.__map.queryRenderedFeatures({ layers: ["france-fill"] });
          return ["roussillon", "languedoc"].every(id => visible.some(f => f.properties.region === id));
        });
        await idle();
      }
      await nav(alsaceName);
      await idle();
      await page.screenshot({ path: `${out}/${lang}-${mobile ? "mobile" : "desktop"}.png` });
      await page.goto(new URL(`/?debug&lang=${lang}&kind=fr&id=${gc.id}`, base).href);
      await place.getByRole("heading", { name: gc.name, exact: true }).waitFor();
      await page.reload();
      await place.getByRole("heading", { name: gc.name, exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem("winegis.basemap")), basemap);
      assert.equal(await page.locator("html").getAttribute("lang"), lang);
      assert.deepEqual(errors, []);
      const sizes = (await Promise.all(requests.map(async req => {
        const response = await req.response();
        assert.ok(response && [200, 204, 304].includes(response.status()), req.url());
        return (await req.sizes()).responseBodySize;
      }))).filter(n => n > 0);
      assert.ok(sizes.length > 0, "no vector tile bodies received");
      const maxTile = Math.max(...sizes);
      if (maxTile > 460 * 1024) console.warn(`warning: a vector tile is ${maxTile} bytes, above 460 KiB; the limit is 512 KiB`);
      assert.ok(maxTile < 512 * 1024, "compressed vector tile exceeds 512 KiB");
      console.log(JSON.stringify({ lang, mobile, basemap, tiles: sizes.length, maxBytes: Math.max(...sizes), totalBytes: sizes.reduce((a, b) => a + b, 0) }));
      await context.close();
    }
  }
} finally {
  await browser.close();
}

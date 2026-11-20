// Fresh Burgundy/Bordeaux data and the existing Rhône catalogue must be served locally.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const url = new URL(process.argv[2] ?? "http://127.0.0.1:8090");
assert.equal(url.hostname, "127.0.0.1");
const out = ".tmp/shots/france-existing-geometry";
await mkdir(out, { recursive: true });
const browser = await launch();
const id = "chablis-premier-cru-butteaux";
try {
  for (const [lang, width, height, remove, missing, estimate] of [
    ["ko", 1440, 900, "강조 해제", "경계를 임의로 그리지 않습니다.", "추정 경계"],
    ["en", 390, 844, "Remove highlight", "No boundaries have been inferred.", "Estimated boundary"],
    ["ja", 390, 844, "ハイライトを削除", "境界の推測は行っていません。", "推定境界"],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const pageErrors = [];
    page.on("pageerror", e => pageErrors.push(e.message));
    await page.goto(`${url.origin}/?debug&lang=${lang}&region=burgundy`);
    await page.waitForFunction(() => !!window.__map);
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    const choose = async (query, title) => {
      await page.locator(".search input").fill(query);
      await page.locator("#search-results").getByRole("button", { name: title }).first().click();
      await page.locator(".place h2").filter({ hasText: title }).waitFor();
    };
    const hasButteauxSelection = () => page.waitForFunction(async id => {
      const m = window.__map;
      const outlines = await m.getSource("selection-line")?.getData();
      return !m.isMoving() && outlines?.features.some(f => f.properties.id === id);
    }, id);
    await choose("Butteaux", /^Butteaux/);
    await page.locator(".place").getByText(estimate, { exact: true }).waitFor();
    await hasButteauxSelection();
    await page.waitForFunction(id => window.__map.queryRenderedFeatures({ layers: ["aoc-fill"] })
      .some(f => f.properties.id === id), id);
    await page.screenshot({ path: `${out}/${lang}-butteaux.png` });
    await page.locator(".place-close").click();

    for (const [query, title, key] of [
      [lang === "ko" ? "생트푸아" : "Sainte-Foy", /^Sainte-Foy Côtes de Bordeaux/, "sainte-foy"],
      ["Visan", /Côtes du Rhône Villages Visan/, "visan"],
    ]) {
      await choose(query, title);
      await page.locator(".place").getByText(missing, { exact: false }).waitFor();
      assert.equal(await page.locator(".place .actions").count(), 0);
      assert.equal(await page.locator(".place").getByRole("button", { name: remove, exact: true }).count(), 0);
      await page.waitForFunction(async () => {
        const m = window.__map;
        const sources = ["selection-area", "selection-line", "pick"];
        if (!sources.every(id => m.getSource(id) && m.isSourceLoaded(id))) return false;
        const data = await Promise.all(sources.map(id => m.getSource(id).getData()));
        const layers = ["selection-fill", "selection-outline", "aoc-selected", "climat-pick", "bx-pick", "rh-pick"]
          .filter(id => m.getLayer(id));
        if (!data.every(d => d.features.length === 0)) return false;
        // The panel's padding changes trigger another map render after the first empty frame.
        const start = performance.now();
        do {
          if (!m.loaded() || m.isMoving() || m.queryRenderedFeatures({ layers }).length !== 0) return false;
          await new Promise(requestAnimationFrame);
        } while (performance.now() - start < 350);
        return true;
      }, null, { timeout: 60000 });
      await page.screenshot({ path: `${out}/${lang}-${key}.png` });
      await page.locator(".place-close").click();
      await hasButteauxSelection();
    }
    await page.reload();
    await page.waitForFunction(() => !!window.__map);
    assert.equal(await page.locator("html").getAttribute("lang"), lang);
    assert.deepEqual(pageErrors, []);
    console.log(`PASS ${lang} ${width}×${height}: climat tiles, catalogue-only detail, previous highlight retained, reload`);
    await page.close();
  }
} finally {
  await browser.close();
}

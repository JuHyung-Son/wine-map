// CHROME=... node web/scripts/legend-filters.mjs http://127.0.0.1:8090 .tmp/legend
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const [base, out = ".tmp/legend"] = process.argv.slice(2);
assert.equal(new URL(base).hostname, "127.0.0.1");
const browser = await launch();
const cases = [
  ["burgundy", "aoc-fill", [4.953, 47.162], 13, "ko", true],
  ["barolo", "barolo-boundary-fill", [7.94, 44.61], 11, "en", false],
  ["priorat", "priorat-fill", [0.81, 41.2], 11, "ja", true],
  ["napa", "ava-region-fill", [-122.4, 38.5], 9, "en", false, "ava-parent-label"],
  ["barossa", "barossa-boundary-fill", [138.95, -34.5], 10, "ko", false, "barossa-boundary-outline"],
];
try {
  for (const [region, fill, center, zoom, lang, chip, parent] of cases) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(20000);
    await page.goto(base + "/?debug&region=" + region + "&lang=" + lang);
    await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"));
    await page.evaluate(() => {
      window.__map.on("error", e => {
        if (/opacity|expression/i.test(e.error.message)) throw e.error;
      });
    });
    const settle = () => page.waitForFunction(() => {
      const map = window.__map;
      return map.loaded() && !map.isMoving() && map.areTilesLoaded();
    }, null, { timeout: 60000, polling: 200 });
    await settle();
    if (!await page.evaluate(() => !!window.__map.getTerrain())) await page.click(".terrain-ctrl button");
    await page.waitForFunction(() => !!window.__map.getTerrain());
    await settle();
    await page.evaluate(({center, zoom}) => window.__map.jumpTo({center, zoom, pitch: 45}), {center, zoom});
    await settle();
    const open = async () => {
      const summary = page.locator(".compact-legend:not([open]) > summary");
      if (await summary.isVisible()) await summary.click();
      await page.locator(".legend-mode").waitFor();
    };
    const paint = (id = fill, property = "fill-opacity") =>
      page.evaluate(([id, prop]) => window.__map.getPaintProperty(id, prop), [id, property]);
    const mode = page.locator(".legend-mode button");
    await open();
    for (const style of ["satellite", "atlas"]) {
      console.log(region, style);
      const original = await paint();
      assert.ok(original);
      if (chip) {
        const button = page.locator(".legend-chip").first();
        await button.press("Enter");
        await settle();
        assert.equal(await button.getAttribute("aria-pressed"), "false");
        assert.notDeepEqual(await paint(), original);
        await button.press("Space");
        await settle();
        assert.deepEqual(await paint(), original);
      }
      if (parent) {
        const property = parent.endsWith("label") ? "text-opacity" : "line-opacity";
        const before = await paint(parent, property);
        const input = page.locator(".legend-controls input");
        await input.check();
        await settle();
        assert.equal(await paint(parent, property), 0);
        await input.uncheck();
        await settle();
        assert.deepEqual(await paint(parent, property), before);
      }
      // Compare the map itself, excluding controls. An opacity of zero alone cannot
      // detect a stale terrain texture.
      const centerPixels = () => page.screenshot({clip: {x: 510, y: 300, width: 260, height: 180}});
      const filled = await centerPixels();
      await mode.last().click();
      await settle();
      assert.equal(await paint(), 0);
      // loaded() can be true while the previous fill is still fading.
      await page.evaluate(async () => {
        const map = window.__map;
        const idle = map.once("idle");
        map.triggerRepaint();
        await idle;
      });
      assert.ok(await page.evaluate(() => !!window.__map.getTerrain() && window.__map.getPitch() > 0));
      assert.notDeepEqual(await centerPixels(), filled, region + " still shows the previous fill");
      await page.screenshot({path: out + "/" + region + "-" + style + ".png"});
      await mode.first().click();
      await settle();
      assert.deepEqual(await paint(), original);
      if (style === "satellite") {
        await mode.last().click();
        await page.click(".layer-tile");
        await page.locator(".layer-card .layer-group").first().getByRole("radio").last().click();
        if (await page.locator(".layer-card").isVisible()) await page.click(".layer-tile");
        await page.waitForFunction(() => !!window.__map.getLayer("hillshade"));
        await settle();
        await open();
        assert.equal(await paint(), 0);
        await mode.first().click();
        await settle();
      }
      assert.deepEqual(errors, []);
    }
    await page.close();
  }
} finally {
  await browser.close();
}

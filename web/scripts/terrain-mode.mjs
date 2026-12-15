// Exercise MapLibre gestures and the shared French DEM. Place france-terrain-unified.pmtiles
// in the local server's data directory before starting the server.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? "../.tmp/shots";
await mkdir(out, { recursive: true });
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const button = page.locator(".terrain-ctrl button");
  const idle = () => page.waitForFunction(() => {
    const map = window.__map;
    return map?.loaded() && map.areTilesLoaded() && !map.isMoving();
  }, null, { timeout: 60000 });

  async function check(name, enabled) {
    await idle();
    const view = await page.evaluate(() => {
      const map = window.__map;
      return { terrain: map.getTerrain()?.source ?? null, pitch: map.getPitch(), zoom: map.getZoom(),
        tiles: map.getStyle().sources.terrain.tiles[0] };
    });
    console.log(name, view);
    await page.screenshot({ path: `${out}/${name}.png` });
    assert.equal(view.terrain, enabled ? "terrain" : null);
    assert.equal(await button.getAttribute("aria-pressed"), String(enabled));
    if (enabled) assert.ok(view.pitch > 0);
    return view;
  }

  await page.goto(`${base}/?debug&lang=en`);
  await idle();
  await page.evaluate(() => window.__map.jumpTo({ pitch: 25 }));
  await check("jump", false);
  await page.evaluate(() => window.__map.jumpTo({ pitch: 0 }));
  await button.click();
  await page.waitForFunction(() => !!window.__map.getTerrain());
  await idle();
  // Arbois at z12, without selecting Jura. A missing archive or 204 is not a pass.
  const arbois = page.waitForResponse(r =>
    /\/tiles\/france-terrain-unified\/(11\/1056\/721|12\/2113\/1442|13\/4227\/2884)\.png$/.test(new URL(r.url()).pathname));
  await page.evaluate(() => window.__map.jumpTo({ center: [5.774, 46.903], zoom: 12.2 }));
  const tile = await arbois;
  assert.equal(tile.status(), 200);
  assert.match(tile.headers()["content-type"], /^image\/png/);
  const jura = await check("arbois", true);
  assert.match(jura.tiles, /\/tiles\/france-terrain-unified\//);
  assert.equal(await page.getByRole("radio", { name: "Burgundy", exact: true }).getAttribute("aria-checked"), "true");

  await page.evaluate(() => {
    const map = window.__map;
    const source = map.getSource("terrain");
    const setStyle = map.setStyle;
    let reloads = 0;
    map.setStyle = function (...args) { reloads++; return setStyle.apply(this, args); };
    window.checkDEM = () => ({ same: map.getSource("terrain") === source, reloads });
  });
  await page.getByRole("radio", { name: "Bordeaux", exact: true }).click();
  await page.waitForFunction(() => window.__map.getCenter().lng < 1);
  assert.equal((await check("switch", true)).tiles, jura.tiles);
  assert.deepEqual(await page.evaluate(() => window.checkDEM()), { same: true, reloads: 0 });

  await page.fill("input[type=search]", "Muenchberg");
  await page.locator("#search-results button", { hasText: "Alsace Grand Cru Muenchberg" }).first().waitFor();
  await page.keyboard.press("Enter");
  await page.locator(".place h2", { hasText: "Muenchberg" }).waitFor();
  const result = await check("search", true);
  assert.equal(result.tiles, jura.tiles);
  assert.deepEqual(await page.evaluate(() => window.checkDEM()), { same: true, reloads: 0 });
  assert.ok(result.zoom > 14);

  for (const gesture of ["pitch", "compass"]) {
    await button.click();
    await page.waitForFunction(() => !window.__map.getTerrain() && window.__map.getPitch() === 0);
    await idle();
    const compass = gesture === "compass";
    const start = compass ? await page.locator(".maplibregl-ctrl-compass").boundingBox() : { x: 768, y: 538 };
    const mouseButton = compass ? "left" : "right";
    await page.mouse.move(start.x + 12, start.y + 12);
    await page.mouse.down({ button: mouseButton });
    await page.mouse.move(start.x + 12, start.y - 85, { steps: 12 });
    await page.mouse.up({ button: mouseButton });
    const view = await check(gesture, true);
    assert.ok(view.pitch < 55, "the default 60° camera must not replace the drag");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

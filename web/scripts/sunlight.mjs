// CHROME=... node web/scripts/sunlight.mjs http://127.0.0.1:8090 .tmp/sunlight
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const out = process.argv[3] ?? ".tmp/sunlight";
const only = process.argv[4]; // e.g. burgundy,napa
const browser = await launch();
const layer = "sunlight-hillshade";
const errors = [];
try {
  for (const [region, lang, center] of [
    ["burgundy", "en", [4.95, 47.16]],
    ["barolo", "ko", [7.94, 44.61]],
    ["priorat", "ja", [0.81, 41.19]],
    ["napa", "en", [-122.42, 38.49]],
    ["barossa", "ko", [138.98, -34.53]],
  ].filter(([region]) => !only || only.split(",").includes(region))) {
    const mobile = lang !== "en";
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1220, height: 800 } });
    page.on("pageerror", e => errors.push(e.message));
    const idle = () => page.waitForFunction(() => {
      const m = window.__map;
      return m?.loaded() && m.areTilesLoaded() && !m.isMoving();
    }, null, { timeout: 60000 });
    const toggle = page.locator(".weather-pill");
    const slider = page.locator("#sunlight-slider");
    const play = page.locator(".sunlight-time button");
    const terrain = page.locator(".terrain-ctrl button");
    const date = region === "barossa" ? "1221" : "0621";
    await page.goto(base + "/?debug&region=" + region + "&lang=" + lang);
    await page.waitForFunction(() => window.__map && !document.querySelector(".terrain-ctrl button")?.disabled);
    await toggle.waitFor(); // available in 2D too
    await terrain.click();
    await page.waitForFunction(() => window.__map.getPitch() > 50 && !window.__map.isMoving());
    await page.evaluate(center => window.__map.jumpTo({ center, zoom: 13, bearing: 0, pitch: 48 }), center);
    await idle();
    let requests = 0;
    page.on("request", r => { if (/\/tiles\/[^/]*terrain/.test(r.url())) requests++; });
    await toggle.click();
    if (mobile) await page.getByRole("tab").last().click();
    await page.waitForURL("**&sun=live");
    await page.locator(".sunlight-card input[type=radio]").nth(region === "barossa" ? 3 : 1).check();
    await slider.fill("900");
    await page.waitForURL("**&sun=" + date + "-1500");
    assert.equal(await slider.getAttribute("aria-valuetext"), "15:00");
    assert.equal(await page.getByRole("radiogroup").locator("input[type=radio]").count(), 4);
    await page.waitForFunction(id => !!window.__map.getLayer(id), layer);
    await idle();
    // Sunlight can request finer DEM tiles than the downsampled 3D mesh.
    assert.equal(await page.evaluate(() => {
      const { hillshade, terrain } = window.__map.getStyle().sources;
      return hillshade.tileSize === terrain.tileSize && hillshade.maxzoom === terrain.maxzoom;
    }), true);
    const angle = () => page.locator(".sunlight-compass g").evaluate(g => g.transform.baseVal.getItem(0).angle);
    const initial = await angle();
    await page.evaluate(() => window.__map.setBearing(65));
    await idle();
    assert.ok(Math.abs(await angle() - (initial + 295) % 360) < 0.01);
    await page.evaluate(() => window.__map.setBearing(0));
    await idle();
    for (const plan of [false, true]) {
      if (plan) {
        if (mobile) await toggle.click(); // the sheet covers the layers button
        await page.locator(".layer-tile").click();
        await page.locator(".layer-card .layer-group").first().getByRole("radio").last().click();
        if (await page.locator(".layers.open").count()) await page.locator(".layer-tile").click();
        if (mobile) await toggle.click();
        await page.waitForFunction(id => {
          const m = window.__map;
          return m.getLayer(id) && m.getLayer("hillshade") && m.getLayoutProperty("hillshade", "visibility") === "none";
        }, layer);
      }
      await slider.fill("540");
      await page.waitForFunction(id => {
        const m = window.__map;
        if (!m.getLayer(id)) return false;
        const az = m.getPaintProperty(id, "hillshade-illumination-direction");
        return az > 0 && az < 180 && m.getLight().anchor === "map" && Math.abs(m.getLight().position[1] + 90 - az) < 0.001;
      }, layer);
      await idle();
      const prefix = out + "/" + region + (plan ? "-plan" : "-satellite");
      await page.screenshot({ path: prefix + "-am.png" });
      await slider.fill("900");
      await page.waitForFunction(id => window.__map.getPaintProperty(id, "hillshade-illumination-direction") > 180, layer);
      await idle();
      await page.screenshot({ path: prefix + "-pm.png" });
      requests = 0;
      await play.click();
      await page.waitForFunction(() => document.querySelector("#sunlight-slider").valueAsNumber >= 930);
      await play.click();
      const paused = await slider.inputValue();
      await page.waitForTimeout(250);
      assert.equal(await slider.inputValue(), paused);
      assert.equal(requests, 0, "playback should not request terrain tiles");
    }
    await page.locator(".sunlight-card input[type=radio]").nth(region === "barossa" ? 1 : 3).check();
    await slider.fill("1200");
    await page.locator(".sunlight-hint").waitFor();
    // The page is on Atlas here: night keeps its ordinary relief and adds no twilight.
    await page.waitForFunction(id => !window.__map.getLayer("sunlight-twilight") &&
      window.__map.getLayoutProperty("hillshade", "visibility") === "visible" &&
      window.__map.getPaintProperty(id, "hillshade-exaggeration") === 0, layer);
    assert.equal(await page.locator(".sunlight-compass g").count(), 0);
    await idle();
    await page.screenshot({ path: out + "/" + region + "-night.png" });
    await play.click();
    await page.waitForFunction(() => document.querySelector("#sunlight-slider").valueAsNumber < 450);
    await slider.fill("720");
    await page.waitForURL("**&sun=*-1200");
    assert.equal(await slider.inputValue(), "720");
    await toggle.click();
    await page.waitForFunction(id => {
      const m = window.__map;
      return !m.getLayer(id) && m.getLayoutProperty("hillshade", "visibility") === "visible" &&
        m.getLight().anchor === "viewport" && !new URL(location.href).searchParams.has("sun");
    }, layer);
    await toggle.click();
    assert.equal(await slider.inputValue(), "720");
    await play.click();
    await terrain.click();
    // Leaving 3D keeps the sun: relief shading also reads in plan view.
    await page.waitForFunction(id => window.__map.getPitch() === 0 && !!window.__map.getLayer(id), layer);
    await page.waitForFunction(() => !new URL(location.href).searchParams.has("terrain"));
    await play.click();
    await toggle.click();
    await page.waitForFunction(id => !window.__map.getLayer(id), layer);
    await page.close();
    console.log(region, "passed");
  }
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto(base + "/?debug&lang=ja&terrain=1&sun=0321-0730#map");
  await page.waitForFunction(id => !!window.__map?.getLayer(id), layer);
  assert.equal(await page.locator("#sunlight-slider").inputValue(), "450");
  assert.equal(await page.locator(".sunlight-time button").count(), 0);
  await page.locator("#sunlight-slider").press("ArrowRight");
  await page.waitForURL("**sun=0321-0740#map");
  await page.reload();
  await page.waitForFunction(id => !!window.__map?.getLayer(id), layer);
  assert.equal(await page.locator("#sunlight-slider").inputValue(), "460");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

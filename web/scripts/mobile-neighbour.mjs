// Tap two neighbouring grand crus without closing the mobile detail sheet.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
try {
  for (const lang of ["ko", "en", "ja"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/?debug&lang=" + lang);
    await page.waitForFunction(() => window.__map?.getLayer("aoc-fill"));
    await page.evaluate(() => window.__map.jumpTo({ center: [4.738, 46.9478], zoom: 15 }));
    const pin = async (id, minY, maxY) => (await page.waitForFunction(({ id, minY, maxY }) => {
      const m = window.__map;
      if (m.isMoving()) return false;
      for (let y = minY; y <= maxY; y += 6) for (let x = 54; x < innerWidth - 60; x += 8) {
        if (document.elementFromPoint(x, y) !== m.getCanvas()) continue;
        const other = m.queryRenderedFeatures([x,y], {layers:["domaine-dot","chateau-dot","ld-hit"]});
        if (other.some(f => f.layer.id !== "ld-hit" || f.properties.c === 0)) continue;
        if (m.queryRenderedFeatures([x,y], {layers:["aoc-fill"]})[0]?.properties.id === id)
          return { x, y, coord: m.unproject([x,y]).toArray() };
      }
      return false;
    }, {id,minY,maxY})).jsonValue();
    const first = await pin("montrachet", 540, 720);
    await page.touchscreen.tap(first.x, first.y);
    const title = page.locator(".place h2");
    await title.filter({hasText:/^Montrachet$/}).waitFor();
    await page.waitForFunction(coord => {
      const m = window.__map, p = m.project(coord);
      return !m.isMoving() && document.elementFromPoint(p.x,p.y) === m.getCanvas();
    }, first.coord, {timeout:5000});
    const next = await pin("chevalier-montrachet", 132, 450);
    const camera = () => page.evaluate(() => ({ center: window.__map.getCenter().toArray(), zoom: window.__map.getZoom() }));
    const before = await camera();
    assert.equal(before.zoom, 15);
    await page.touchscreen.tap(next.x, next.y);
    await title.filter({hasText:/^Chevalier-Montrachet$/}).waitFor();
    await page.screenshot({path: new URL(`../../.tmp/shots/mobile-neighbour-${lang}.png`, import.meta.url).pathname});
    assert.deepEqual(await camera(), before);
    assert.equal(await page.locator(".place").count(), 1);
    const highlighted = id => page.evaluate(async id =>
      (await window.__map.getSource("selection-line").getData()).features.some(f => f.properties.id === id), id);
    const waitRemoved = id => page.waitForFunction(async id =>
      !(await window.__map.getSource("selection-line").getData()).features.some(f => f.properties.id === id), id);
    assert.ok(await highlighted("montrachet"));
    assert.ok(await highlighted("chevalier-montrachet"));
    const back = await pin("montrachet", 154, 450);
    await page.touchscreen.tap(back.x, back.y);
    await waitRemoved("montrachet");
    // Toggling a previously selected field does not disturb the current field.
    await title.filter({hasText:/^Chevalier-Montrachet$/}).waitFor();
    assert.ok(await highlighted("chevalier-montrachet"));
    assert.deepEqual(await camera(), before);
    await page.waitForTimeout(400);
    const current = await pin("chevalier-montrachet", 132, 450);
    await page.touchscreen.tap(current.x, current.y);
    await waitRemoved("chevalier-montrachet");
    await title.waitFor({state:"detached"});
    await page.waitForTimeout(400);
    const select = await pin("montrachet", 154, 450);
    await page.touchscreen.tap(select.x, select.y);
    await title.filter({hasText:/^Montrachet$/}).waitFor();
    await page.locator(".place-close").click();
    await title.waitFor({state:"detached"});
    // Closing details retains the highlight; tapping it again removes it.
    assert.ok(await highlighted("montrachet"));
    await page.waitForTimeout(400);
    const remove = await pin("montrachet", 154, 450);
    await page.touchscreen.tap(remove.x, remove.y);
    await waitRemoved("montrachet");
    assert.equal(await title.count(), 0);
    await page.screenshot({path: new URL(`../../.tmp/shots/mobile-neighbour-toggle-${lang}.png`, import.meta.url).pathname});
    console.log("PASS", lang, "current, previous, and closed-detail highlights toggle off");
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally { await browser.close(); }

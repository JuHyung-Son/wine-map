// CHROME=... node web/scripts/rhone-rvf-coverage.mjs http://127.0.0.1:8267
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const id = "rhone-rvf-4497138";
const wine = id + "-chavaroche";
async function get(path) {
  const response = await fetch(base + path);
  assert.ok(response.ok, path);
  return response.json();
}
const producer = await get("/api/producer/" + id);
assert.equal(producer.coord_src, "rvf-ban-housenumber");
assert.match(producer.address, /197 Impasse de la Mine/);
const { wines } = await get("/api/wines?place=rh%3Arh-ld-69007-chavaroche");
assert.ok(wines.some(w => w.id === wine && w.via === "vineyard"));

const browser = await launch();
try {
  for (const [lang, viewport, evidenceText] of [
    ["ko", { width: 1440, height: 900 }, "RVF에 공개된 생산자 주소를 BAN으로 확인한 위치입니다."],
    ["en", { width: 1440, height: 900 }, "Producer address published by RVF and matched against BAN."],
    ["ja", { width: 390, height: 844 }, "RVFが公開した生産者の住所をBANで照合した位置です。"],
  ]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/?debug&lang=" + lang);
    await page.waitForFunction(() => window.__map?.getLayer("domaine-dot"));
    await page.evaluate(center => window.__map.jumpTo({ center, zoom: 16, pitch: 0, bearing: 0 }), producer.lonlat);
    await page.waitForFunction(id => window.__map.queryRenderedFeatures({ layers: ["domaine-dot"] }).some(f => f.properties.id === id), id);
    const xy = await page.evaluate(coords => {
      const map = window.__map;
      const { x, y } = map.project(coords);
      const rect = map.getCanvas().getBoundingClientRect();
      return [rect.left + x, rect.top + y];
    }, producer.lonlat);
    await page.mouse.click(...xy);
    await page.getByRole("heading", { name: "Domaine Chambeyron", exact: true }).waitFor();
    await page.getByText(evidenceText, { exact: false }).waitFor();
    await page.locator(".place .cuvees button").filter({ hasText: "Chavaroche" }).click();
    await page.getByRole("heading", { name: "Chavaroche", exact: true }).waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("Rhône RVF pin, address provenance and representative wine: ko/en/ja, desktop/mobile");
} finally {
  await browser.close();
}

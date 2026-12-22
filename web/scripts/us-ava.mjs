// US AVA regions built from content/us-avas.geojson. Local by default; needs no .data/build/ava.geojson.
//   CHROME=… node web/scripts/us-ava.mjs [baseURL] [shot dir]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";
import { selectRegion } from "./region-navigation.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = process.argv[3] ?? ".tmp/shots";
mkdirSync(shots, { recursive: true });
const browser = await launch();
const errors = [];
const REGIONS = [
  ["paso-robles", "파소 로블스", "ava-9-84"],
  ["santa-barbara", "샌타바버라", "ava-9-162"],
  ["walla-walla", "왈라왈라 밸리", "ava-9-249"],
  ["finger-lakes", "핑거 레이크스", "ava-9-128"],
  ["us-ava", "그 외 미국 AVA", null],
];
const open = async page => {
  await page.goto(base + "/?debug&lang=ko");
  await page.waitForFunction(() => window.__map?.getLayer("ava-region-fill"));
};
const settled = page => page.waitForFunction(() => window.__map?.isSourceLoaded("ava") && !window.__map.isMoving());
const fills = page => page.evaluate(() => [...new Set(window.__map.queryRenderedFeatures({ layers: ["ava-region-fill"] }).map(f => f.properties.region))]);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", e => errors.push(e.message));
  await open(page);
  const index = await (await page.request.get(base + "/api/avas")).json();
  assert.ok(index.entries.length >= 276, "AVA count " + index.entries.length);
  for (const [id, label, ava] of REGIONS) {
    await selectRegion(page, label, false);
    await settled(page);
    await page.waitForFunction(id => window.__map.queryRenderedFeatures({ layers: ["ava-region-fill"] }).some(f => f.properties.region === id), id);
    assert.ok(await page.evaluate(() => window.__map.queryRenderedFeatures({ layers: ["ava-label", "ava-parent-label", "region-origin-label"] }).length) > 0, id + " has names before any selection");
    await page.screenshot({ path: `${shots}/us-${id}.png` });
    if (!ava) continue;
    const entry = index.entries.find(e => e.id === ava);
    await page.locator(".appellation-select").selectOption(ava);
    await page.getByRole("heading", { name: entry.name, exact: true }).waitFor();
    assert.ok((await page.locator("body").innerText()).includes(entry.source === "ttb" ? "TTB" : "UC Davis"), "source of " + entry.name);
    await settled(page);
    await page.screenshot({ path: `${shots}/us-${id}-panel.png` });
    await open(page); // closes the panel, which hides the picker
  }
  // Panning away from a named region hands over to the national one, and back.
  await page.evaluate(() => window.__map.jumpTo({ center: [-98.7, 30.3], zoom: 8.5 }));
  await settled(page);
  assert.deepEqual(await fills(page), ["us-ava"]);
  await page.screenshot({ path: `${shots}/us-texas.png` });
  await page.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  mobile.on("pageerror", e => errors.push(e.message));
  await open(mobile);
  await selectRegion(mobile, "핑거 레이크스", true);
  await settled(mobile);
  await mobile.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ["ava-region-fill"] }).some(f => f.properties.region === "finger-lakes"));
  await mobile.screenshot({ path: `${shots}/us-mobile.png` });
  assert.deepEqual(errors, []);
  console.log("us-ava ok:", index.entries.length, "AVAs");
} finally {
  await browser.close();
}

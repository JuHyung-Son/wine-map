// CHROME=... node web/scripts/rhone-coverage.mjs http://127.0.0.1:8264
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const expected = {
  "26347-l-hermite": ["m-chapoutier-l-ermite-rouge", "m-chapoutier-l-ermite-blanc"],
  "26347-le-meal": ["m-chapoutier-le-meal-rouge", "m-chapoutier-le-meal-blanc"],
  "26347-les-greffieux": ["m-chapoutier-les-greffieux"],
  "26347-bessar": ["delas-freres-les-bessards", "m-chapoutier-le-pavillon"],
  "69007-la-brocarde": ["christophe-billon-la-brocarde"],
  "69007-cote-rozier": ["christophe-billon-cote-rozier"],
  "69007-la-vialliere": ["christophe-billon-la-vialliere"],
  "69007-lancement": ["semaska-lancement"],
  "69253-maison-rouge": ["duclaux-maison-rouge"],
  "84037-la-grenade": ["m-chapoutier-lieu-dit-la-grenade-rouge"],
  "30254-la-coste": ["mayard-lirac-rouge"],
};
for (const [id, wines] of Object.entries(expected)) {
  const ref = "rh:rh-ld-" + id;
  const response = await fetch(base + "/api/wines?place=" + encodeURIComponent(ref));
  assert.ok(response.ok, ref);
  const { place, wines: linked } = await response.json();
  assert.equal(place.ref, ref);
  if (id === "26347-bessar") assert.equal(place.name, "Les Bessards");
  for (const wine of wines) assert.ok(linked.some(w => w.id === wine && w.via === "vineyard"), wine);
}
const response = await fetch(base + "/api/producers");
assert.ok(response.ok);
const producers = await response.json();
for (const id of [
  "e-guigal", "rene-rostaing", "les-vins-de-vienne", "ogier", "gabriel-meffre", "arnoux-et-fils",
  "domaine-billon-christophe", "domaine-duclaux", "domaine-burgaud", "domaine-semaska",
  "domaine-mayard", "domaine-la-graveirette", "domaine-jerome-gradassi",
]) {
  const p = producers.find(p => p.id === id);
  assert.equal(p?.region, "rhone", id);
  assert.equal(p.lonlat?.length, 2, id);
  assert.equal(p.coord_src, "ban-housenumber", id);
  assert.match(p.coord_evidence, /https:\/\//, id);
}

const browser = await launch();
try {
  for (const [lang, viewport, originNote] of [
    ["ko", { width: 1440, height: 900 }, "기갈의 La Mouline은 Côte Blonde의 한 포도밭에서 나옵니다."],
    ["en", { width: 1440, height: 900 }, "Guigal sources La Mouline from a vineyard in Côte Blonde."],
    ["ja", { width: 390, height: 844 }, "ギガルのLa Moulineは、Côte Blondeのブドウ畑に由来します。"],
  ]) {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/?debug&lang=" + lang);
    await page.waitForFunction(() => window.__map?.getLayer("rh-ld-label"));
    await page.evaluate(() => window.__map.jumpTo({ center: [4.834145, 45.07637], zoom: 16, pitch: 0, bearing: 0 }));
    await page.waitForFunction(() => {
      const m = window.__map;
      return m.queryRenderedFeatures({ layers: ["rh-ld-label"] }).some(f => f.properties.id === "rh-ld-26347-bessar" && f.properties.n === "Les Bessards");
    });
    const clickAt = async coords => page.mouse.click(...await page.evaluate(coords => {
      const m = window.__map;
      const { x, y } = m.project(coords);
      const bounds = m.getCanvas().getBoundingClientRect();
      return [x + bounds.left, y + bounds.top];
    }, coords));
    await clickAt([4.834145, 45.07637]);
    await page.getByRole("heading", { name: "Les Bessards", exact: true }).waitFor();
    await page.getByRole("button", { name: "Le Pavillon", exact: true }).click();
    await page.getByRole("heading", { name: "Le Pavillon", exact: true }).waitFor();
    await page.locator(".place-close").click();
    const guigal = producers.find(p => p.id === "e-guigal").lonlat;
    await page.evaluate(center => window.__map.jumpTo({ center, zoom: 16, pitch: 0, bearing: 0 }), guigal);
    await page.waitForFunction(() => window.__map.queryRenderedFeatures({ layers: ["domaine-dot"] }).some(f => f.properties.id === "e-guigal"));
    await clickAt(guigal);
    await page.getByRole("heading", { name: "E. Guigal", exact: true }).waitFor();
    await page.locator(".place .cuvees button").filter({ hasText: "Côte-Rôtie La Mouline" }).click();
    await page.getByText(originNote, { exact: false }).waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("Rhône: 11 lieu-dit wine lists, 13 producer pins, and map/details on desktop and mobile in ko/en/ja");
} finally {
  await browser.close();
}

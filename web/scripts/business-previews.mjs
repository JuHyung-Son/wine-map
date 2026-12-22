// CHROME=... node web/scripts/business-previews.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.equal(new URL(base).hostname, "127.0.0.1");

async function expectPins(frame, names, highlighted) {
  await frame.waitForFunction(async ({names, highlighted}) => {
    const map = window.__map;
    if (!map?.isStyleLoaded() || map.isMoving()) return false;
    for (const source of ["domaines", "chateaux"]) {
      if ((await map.getSource(source).getData()).features.length) throw Error("Public pins: " + source);
    }
    const {features} = await map.getSource("pick").getData();
    return features.length === names.length && features.every(({properties}, i) =>
      properties.name === names[i] && properties.highlighted === highlighted);
  }, {names, highlighted});
}

const browser = await launch();
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({viewport: {width, height: 844}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/business");
    const iframe = page.locator("#service-preview iframe");
    await iframe.scrollIntoViewIfNeeded();
    assert.equal(await iframe.getAttribute("src"), "/w/demo?embed=1");
    assert.doesNotMatch(await page.locator("body").innerText(), /singlefile/i);
    const estate = page.frameLocator("#service-preview iframe");
    await estate.locator(".mode:enabled").waitFor();
    assert.equal(await estate.locator(".pin").count(), 4);
    const credits = estate.locator(".maplibregl-ctrl-attrib");
    const text = credits.locator(".maplibregl-ctrl-attrib-inner");
    const toggle = credits.locator("summary");
    await toggle.waitFor();
    assert.match(await text.textContent(), /INAO.*IGN/);
    assert.equal(await text.isVisible(), false, "credits start folded");
    const slider = await estate.locator("label").boundingBox();
    const button = await credits.boundingBox();
    assert.ok(button.x >= slider.x + slider.width, "credits clear the sun slider");
    await toggle.click();
    await text.waitFor();
    const panel = await text.boundingBox();
    assert.ok(panel.y + panel.height <= slider.y, "expanded credits clear the sun slider");
    await toggle.click();
    await text.waitFor({state: "hidden"});
    await estate.locator(".pin").first().click();
    await estate.locator("aside h2", {hasText:"Champeaux"}).waitFor();
    await estate.locator(".mode").click();
    await estate.getByRole("button", {name:"3D", exact:true}).click();
    await estate.locator("input[type=range]").press("ArrowRight");
    assert.equal(await estate.locator("output").innerText(), "16:00");
    await estate.locator(".handle").click();
    assert.equal(await estate.locator("article").count(), 0);

    await page.getByRole("tab", {name:"Importer Portfolio"}).click();
    await page.locator('iframe[src="/p/demo?embed=1"]').waitFor();
    assert.equal(await page.locator(".business-frame a").getAttribute("href"), "/p/demo");
    const frame = await (await iframe.elementHandle()).contentFrame();
    assert.ok(frame);
    await frame.goto(base + "/p/demo?embed=1&debug");
    await frame.locator(".portfolio > header span").waitFor();
    assert.ok(await frame.locator(".portfolio > header span").evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth;
    }));
    const names = await frame.locator(".book-entry strong").allTextContents();
    assert.equal(names.length, 7);
    await expectPins(frame, names, false);
    await frame.getByLabel("Country", {exact:true}).selectOption("France");
    const french = ["Domaine de la Romanée-Conti", "Louis Brochet", "E. Guigal"];
    await expectPins(frame, french, false);
    await frame.locator(".book-entry", {hasText:"E. Guigal"}).click();
    await expectPins(frame, ["E. Guigal"], true);
    await frame.getByText("Back to producers").click();
    await expectPins(frame, french, false);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}

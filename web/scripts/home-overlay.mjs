// CHROME=... node web/scripts/home-overlay.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.equal(new URL(base).hostname, "127.0.0.1");
const out = ".tmp/shots/home-overlay";
await mkdir(out, { recursive: true });
const browser = await launch();
try {
  for (const [width, height] of [[1440, 900], [390, 844], [375, 667]]) {
    const page = await browser.newPage({ viewport: { width, height }, tour: true });
    const errors = [];
    const heavy = ["/api/priorat", "/api/producers", "/api/rhone"];
    const requests = [];
    page.on("request", request => {
      const path = new URL(request.url()).pathname;
      if (heavy.includes(path)) requests.push(path);
    });
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    const card = page.locator(".home-overlay");
    const input = page.locator('.search-bar input[type="search"]');
    const open = async query => {
      requests.length = 0;
      await page.goto(base + "/?" + query);
      await page.locator(".region-chips, .region-explore").first().waitFor();
      assert.equal(await page.locator(".reels-shortcut").count(), 0);
    };
    for (const query of ["lang=ko", "lang=ja", "lang=en&region=bordeaux", "lang=en&q=Roumier"]) {
      await open(query);
      assert.equal(await card.count(), 0, query);
    }
    await open("lang=en");
    await card.waitFor();
    assert.deepEqual(requests, []);
    assert.equal(await page.locator(".first-visit-hint").count(), 0);
    const box = await card.boundingBox();
    const top = await page.locator(".top-left").boundingBox();
    assert(box && top && box.y >= top.y + top.height);
    assert(box.x + box.width < width / 2 || box.y + box.height < height / 2);
    assert(await card.evaluate(el => el.scrollHeight <= el.clientHeight));
    await page.screenshot({ path: out + "/" + width + ".png" });
    await card.getByRole("button", { name: "Close" }).click();
    assert.equal(await card.count(), 0);
    await open("lang=en");
    assert.equal(await card.count(), 0);
    await page.evaluate(() => localStorage.removeItem("winegis.homeOverlay"));
    await open("lang=en");
    assert.deepEqual(requests, []);
    const started = heavy.map(path => page.waitForRequest(request => new URL(request.url()).pathname === path));
    await card.getByRole("button", { name: "Search a wine label" }).click();
    await Promise.all(started);
    assert.equal(await card.count(), 0);
    assert(await input.evaluate(el => el === document.activeElement));
    await page.keyboard.type("Roumier");
    assert.equal(await input.inputValue(), "Roumier");
    assert.deepEqual(requests.sort(), heavy);
    await page.evaluate(() => localStorage.removeItem("winegis.homeOverlay"));
    await open("lang=en");
    await card.waitFor();
    await input.click();
    assert.equal(await card.count(), 0);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "home checks passed");
  }
} finally {
  await browser.close();
}

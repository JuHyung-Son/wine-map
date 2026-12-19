// CHROME=... node web/scripts/singlefile-hover.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.equal(new URL(base).hostname, "127.0.0.1");
const browser = await launch();
try {
  for (const hasTouch of [false, true]) {
    const page = await browser.newPage({viewport: {width: 1180, height: 820}, hasTouch});
    await page.goto(base + "/demo/singlefile?debug");
    assert.equal(await page.evaluate(() => matchMedia("(hover: hover)").matches), !hasTouch);
    const idle = () => page.waitForFunction(() => window.__map?.loaded() && !window.__map.isMoving());
    await idle();
    const vineyard = page.locator("article button");
    if (hasTouch) await vineyard.tap();
    else await vineyard.click();
    await page.locator("article button[aria-pressed=true]").waitFor();
    await idle();

    const colors = el => el.evaluate(node => {
      const style = getComputedStyle(node);
      return [style.color, style.backgroundColor];
    });
    for (const selector of ["nav button", "article button", ".pin"]) {
      const button = page.locator(selector + "[aria-pressed=true]");
      const label = selector === ".pin" ? button.locator("span") : button;
      await page.mouse.move(5, 5);
      const selected = await colors(label);
      await button.hover();
      assert.ok(await button.evaluate(el => el.matches(":hover")));
      assert.deepEqual(await colors(label), selected, selector + " hover");
      await button.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      assert.ok(await button.evaluate(el => el.matches(":focus-visible")));
      assert.deepEqual(await colors(label), selected, selector + " focus");
    }

    // A touch browser may still match :hover after a tap.
    for (const selector of ["nav button[aria-pressed=false]", ".content > a", ".wine", ".jumps button"]) {
      const el = page.locator(selector).first();
      await page.mouse.move(5, 5);
      const normal = await colors(el);
      await el.hover();
      assert.ok(await el.evaluate(node => node.matches(":hover")));
      if (hasTouch) assert.deepEqual(await colors(el), normal, selector);
      else assert.notDeepEqual(await colors(el), normal, selector);
    }
    await page.close();
    console.log(hasTouch ? "Touch OK" : "Mouse OK");
  }
} finally {
  await browser.close();
}

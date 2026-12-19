// Local regression check for user-controlled library disclosure across renders.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
try {
  for (const populated of [false, true]) {
    const page = await browser.newPage();
    if (populated) {
      await page.addInitScript(() => localStorage.setItem("winegis.library.v1", JSON.stringify({
        saved: [{ kind: "climat", id: "bonnes-mares", name: "Bonnes-Mares" }], recent: [],
      })));
    }
    await page.goto(base + "/?debug&lang=en");
    await page.waitForFunction(() => !!window.__map);
    await page.locator(".search-menu").click();
    const library = page.locator(".drawer.open .library");
    const isOpen = () => library.evaluate(el => el.open);
    assert.equal(await isOpen(), populated);

    await library.locator("summary").click();
    if (populated) {
      await page.locator(".drawer-back").click();
      await page.locator('.drawer-options [aria-current="true"]').click();
      await page.locator(".drawer-back").waitFor();
      assert.equal(await isOpen(), false, "region selection must not reopen the library");
      await library.locator("summary").click();
      await library.locator('li button[aria-pressed="true"]').click();
      await library.locator(".library-open").waitFor({ state: "detached" });
      assert.equal(await isOpen(), true, "removing the last item must not collapse the library");
    }
    const recent = library.locator(".library-tabs button").last();
    await recent.click();
    assert.equal(await recent.getAttribute("aria-pressed"), "true");
    assert.equal(await isOpen(), true, "switching tabs must not collapse the library");
    await page.close();
  }
} finally {
  await browser.close();
}

// Shared browser launch for the check scripts. Uses the real GPU through
// ANGLE/Metal by default (frame rates are meaningful); GL=swiftshader forces
// software rendering for machines without one.
import { chromium } from "playwright";

export function launch() {
  if (!process.env.CHROME) {
    console.error("set CHROME to a chrome-headless-shell binary");
    process.exit(2);
  }
  const args =
    process.env.GL === "swiftshader"
      ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
      : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
  return chromium.launch({ executablePath: process.env.CHROME, args }).then(skipGuide);
}

/** Pick a language: the menu on the desktop map, the button list in the mobile drawer and on pages. */
export async function chooseLanguage(page, lang) {
  const toggle = page.locator(".language-toggle");
  const menu = await toggle.count() > 0;
  if (menu) await toggle.click();
  await page.locator(`${menu ? ".language-list" : ".language-switcher"} [lang="${lang}"]`).click();
  await page.locator(`html[lang="${lang}"]`).waitFor(); // the catalogue may still be loading
}

/**
 * Every page starts with the first-visit tour already seen, so the checks
 * drive the map, not the tour (guide.mjs opts back in with TOUR=1 contexts).
 */
function skipGuide(browser) {
  const seen = () => localStorage.setItem("winegis.guide.v1", "done");
  // Both basemaps stay in the style and only one is visible: "satellite", "atlas", or undefined before the style is there.
  const basemap = () => {
    window.__basemap = () => window.__map?.getLayer("world-imagery")
      && (window.__map.getLayoutProperty("world-imagery", "visibility") === "none" ? "atlas" : "satellite");
  };
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts = {}) => {
    const { tour, ...rest } = opts;
    const ctx = await newContext({ locale: "en-US", ...rest });
    if (!tour) await ctx.addInitScript(seen);
    await ctx.addInitScript(basemap);
    return ctx;
  };
  browser.newPage = async (opts = {}) => {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("close", () => ctx.close().catch(() => {}));
    return page;
  };
  return browser;
}

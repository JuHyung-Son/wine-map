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

/**
 * Every page starts with the first-visit tour already seen, so the checks
 * drive the map, not the tour (guide.mjs opts back in with TOUR=1 contexts).
 */
function skipGuide(browser) {
  const seen = () => localStorage.setItem("winegis.guide.v1", "done");
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts = {}) => {
    const { tour, ...rest } = opts;
    const ctx = await newContext({ locale: "ko-KR", ...rest });
    if (!tour) await ctx.addInitScript(seen);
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

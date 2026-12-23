// First-view timing breakdown. Usage: CHROME=... node scripts/perf.mjs [baseURL]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
const runs = [];
for (let i = 0; i < 3; i++) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__marks = {};
    const iv = setInterval(() => {
      const m = window.__map;
      if (!m) return;
      clearInterval(iv);
      m.once("load", () => (window.__marks.load = performance.now()));
      m.once("idle", () => (window.__marks.idle = performance.now()));
      const onData = () => {
        if (m.getSource("climats") && m.isSourceLoaded("climats") && !window.__marks.climats) window.__marks.climats = performance.now();
      };
      m.on("sourcedata", onData);
    }, 5);
  });
  await page.goto(`${base}/?debug`);
  await page.waitForFunction(() => window.__marks.idle, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const res = performance.getEntriesByType("resource");
    const group = (re) => {
      const xs = res.filter((e) => re.test(e.name));
      return { n: xs.length, kb: Math.round(xs.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), 0) / 1024), end: Math.round(Math.max(0, ...xs.map((e) => e.responseEnd))) };
    };
    return {
      dcl: Math.round(nav.domContentLoadedEventEnd),
      load: Math.round(window.__marks.load),
      climats: Math.round(window.__marks.climats ?? 0),
      idle: Math.round(window.__marks.idle),
      js: group(/\/assets\//),
      index: group(/\/api\/climats/),
      vector: group(/\/tiles\/climats/),
      dem: group(/\/tiles\/terrain/),
      imagery: group(/arcgisonline/),
      glyphs: group(/fonts/),
    };
  });
  runs.push(r);
  await ctx.close();
}
console.log(JSON.stringify(runs, null, 1));
await browser.close();

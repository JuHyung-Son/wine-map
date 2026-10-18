// Check that winegis.com sends GA4 hits: page_view, then a few app events.
//   CHROME=... node scripts/ga.mjs [base]
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "https://winegis.com";
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
const hits = [];
page.on("request", (r) => {
  const u = new URL(r.url());
  if (!u.hostname.endsWith("google-analytics.com") || !u.pathname.endsWith("/collect")) return;
  // batched hits put one event per body line; the first is in the URL
  const lines = [u.search.slice(1), ...(r.postData() ?? "").split("\n")].filter(Boolean);
  for (const l of lines) {
    const p = new URLSearchParams(l);
    if (p.get("en")) hits.push({ en: p.get("en"), tid: p.get("tid") ?? u.searchParams.get("tid") });
  }
});
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base + "/");
await page.waitForSelector(".region-chips .chip");
await page.waitForTimeout(3000);
// a search pick, then a region switch
await page.fill(".search input", "Musigny");
await page.waitForSelector(".search li", { timeout: 10000 });
await page.keyboard.press("Enter");
await page.waitForTimeout(1500);
await page.click(".region-chips .chip:has-text('보르도')").catch(() => {});
await page.waitForTimeout(1500);
// GA flushes queued events on page hide (navigating also counts a second page_view)
await page.goto(base + "/about");
await page.waitForTimeout(3000);
await browser.close();

const names = hits.map((h) => h.en);
console.log(JSON.stringify({ ids: [...new Set(hits.map((h) => h.tid))], events: names, errors }, null, 1));
const need = ["page_view", "search", "select_climat"];
const missing = need.filter((n) => !names.includes(n));
if (missing.length || errors.length) {
  console.error("missing:", missing);
  process.exit(1);
}
console.log("ok");

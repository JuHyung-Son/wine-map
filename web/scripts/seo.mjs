// CHROME=... node web/scripts/seo.mjs [base_url]
// Metadata checks do not require the map dataset (go test -run TestBuiltSEO).
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
// /guide and /about are the English defaults; /ko and /ja keep localized static pages.
const paths = ["/", "/business", "/about", "/guide", "/ko/guide", "/ja/about", "/privacy", "/ko/privacy", "/terms", "/ko/terms", "/refund", "/ja/refund", "/contact", "/ja/contact", "/releases", "/en/regions/galicia", "/ko/regions/galicia", "/ja/regions/galicia"];
const sitemapResponse = await fetch(base + "/sitemap.xml");
assert.equal(sitemapResponse.status, 200);
assert.match(sitemapResponse.headers.get("content-type") ?? "", /^(application|text)\/xml\b/);
const sitemap = await sitemapResponse.text();
assert.ok(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
assert.ok(sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'));
assert.ok(!sitemap.includes("<html"));
const robots = await (await fetch(base + "/robots.txt")).text();
assert.ok(robots.includes("Sitemap: https://winegis.com/sitemap.xml"));
const browser = await launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  for (const path of paths) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    const canonical = `https://winegis.com${path}`;
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}"`), `initial canonical: ${path}`);
    assert.ok(html.includes(`property="og:url" content="${canonical}"`));
    assert.ok(html.includes('property="og:image" content="https://winegis.com/brand/winegis-mark.png"'));
    assert.equal((html.match(/<title>/g) ?? []).length, 1);
    if (path === "/") continue; // Map rendering is covered by smoke.mjs.
    await page.goto(base + path);
    await page.locator("h1").waitFor();
    await page.waitForFunction(() => {
      const logo = document.querySelector(".brand img.mark");
      return logo?.complete && logo.getAttribute("src") === "/brand/winegis-mark.svg" && logo.naturalWidth === 512;
    });
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), canonical);
    // Info pages keep the build-time title; the map homepage is skipped above.
    if (path !== "/") {
      assert.equal(await page.title(), html.match(/<title>(.*?)<\/title>/)[1]);
      assert.equal(await page.locator('meta[property="og:title"]').getAttribute("content"), await page.title());
    } else assert.match(await page.title(), / · WineGIS$/);
  }
  mkdirSync(new URL("../../.tmp/shots/", import.meta.url), { recursive: true });
  await page.goto(base + "/about");
  await page.locator("h1").waitFor();
  await page.screenshot({ path: new URL("../../.tmp/shots/seo-logo-desktop.png", import.meta.url).pathname });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: new URL("../../.tmp/shots/seo-logo-mobile.png", import.meta.url).pathname });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(`SEO PASS: ${paths.length} initial HTML documents, sitemap/robots, ${paths.length - 1} rendered pages`);
} finally {
  await browser.close();
}

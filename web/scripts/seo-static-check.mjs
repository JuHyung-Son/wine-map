#!/usr/bin/env node
// Checks what a crawler sees without running JS, for every URL in the sitemap.
// Usage: node scripts/seo-static-check.mjs dist            (after `npm run build`)
//        node scripts/seo-static-check.mjs http://127.0.0.1:8090
//        node scripts/seo-static-check.mjs https://winegis.com
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const target = process.argv[2] ?? "dist";
const origin = "https://winegis.com";
const remote = /^https?:\/\//.test(target);
// SPA shells: metadata only, no static body text yet.

async function load(path) {
  if (remote) {
    const response = await fetch(target.replace(/\/$/, "") + path, { redirect: "manual" });
    return { status: response.status, robots: response.headers.get("x-robots-tag") ?? "", html: await response.text() };
  }
  const file = path === "/" ? "index.html" : path === "/sitemap.xml" ? "sitemap.xml" : `${path.slice(1)}.html`;
  try { return { status: 200, robots: "", html: await readFile(join(target, file), "utf8") }; }
  catch { return { status: 404, robots: "", html: "" }; }
}
const attr = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
const bodyText = (html) => html.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const failures = [];
const fail = (path, message) => failures.push(`${path}: ${message}`);
const sitemap = await load("/sitemap.xml");
const urls = attr(sitemap.html, /<loc>([^<]+)<\/loc>/g);
if (urls.length === 0) fail("/sitemap.xml", "no URLs");
const listed = new Set(urls);
for (const english of ["/business", "/guide", "/about", "/privacy", "/terms", "/refund", "/contact", "/releases"]) {
  if (!listed.has(origin + english)) fail("/sitemap.xml", `missing English default ${english}`);
}
for (const retired of ["/en/guide", "/en/about", "/en/privacy", "/en/terms", "/en/refund", "/en/contact", "/en/releases"]) {
  if (listed.has(origin + retired)) fail("/sitemap.xml", `lists retired ${retired}; English lives at ${retired.slice(3)}`);
  if (remote) {
    const { status } = await load(retired);
    if (status !== 301) fail(retired, `expected 301 to ${retired.slice(3)}, got ${status}`);
  }
}

for (const url of urls) {
  const path = url.slice(origin.length) || "/";
  const { status, robots, html } = await load(path);
  if (status !== 200) { fail(path, `HTTP ${status}`); continue; }
  if (/noindex/i.test(robots) || /<meta[^>]+name="robots"[^>]+noindex/i.test(html)) fail(path, "noindex");
  const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/g);
  if (canonical.length !== 1 || canonical[0] !== url) fail(path, `canonical ${JSON.stringify(canonical)}`);
  if (!/<title>[^<]{5,}<\/title>/.test(html)) fail(path, "missing title");
  if (!/<meta name="description" content="[^"]{10,}"/.test(html)) fail(path, "missing description");
  const text = bodyText(html);
  if (path === "/") {
    const links = new Set(attr(html, /<a [^>]*href="([^"]+)"/g));
    const guides = [...links].filter((href) => /^\/en\/regions\/[^/]+$/.test(href));
    if (guides.length < 5) fail(path, `only ${guides.length} static links to /en/regions guides`);
    for (const href of guides) if (!listed.has(origin + href)) fail(path, `links ${href}, not in sitemap`);
    if (!links.has("/guide")) fail(path, "no link to /guide");
    continue;
  }
  if (text.length < 800) fail(path, `thin static body (${text.length} chars)`);
  if (!/<h1>/.test(html)) fail(path, "missing h1");
  const lang = attr(html, /<html lang="([^"]+)"/g)[0];
  const englishDefault = ["/business", "/guide", "/about", "/privacy", "/terms", "/refund", "/contact", "/releases"].includes(path);
  if (englishDefault ? lang !== "en" : !path.startsWith(`/${lang}/`)) fail(path, `html lang ${lang}`);
  const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
  if (path === "/business" || path === "/ko/business") {
    for (const [l, href] of [["en", "/business"], ["ko", "/ko/business"], ["x-default", "/business"]]) if (alternates[l] !== origin + href) fail(path, `hreflang ${l}`);
    if (alternates.ja) fail(path, "unexpected Japanese business page");
    continue;
  }
  for (const l of ["ko", "en", "ja", "x-default"]) if (!alternates[l]) fail(path, `missing hreflang ${l}`);
  if (alternates[lang] !== url) fail(path, "hreflang does not include itself");
  for (const [l, href] of Object.entries(alternates)) if (!listed.has(href)) fail(path, `hreflang ${l} → ${href} not in sitemap`);
}
console.log(`${urls.length} sitemap URLs checked against ${target}`);
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log("OK");

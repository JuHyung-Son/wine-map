#!/usr/bin/env node
// Walks docs/feature-map.json against a running WineGIS.
//   npm --prefix web run verify
//   npm --prefix web run verify -- --base http://127.0.0.1:8090 --video
//   node web/scripts/verify.mjs --only map,region:burgundy,search
// Screenshots and summary.json go to artifacts/verify/ (gitignored).
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CHECKS = ["map", "layers", "basin", "language", "explorer", "regions", "story", "terrain", "search", "pages", "guides", "mobile", "version", "source"];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const featureMap = JSON.parse(readFileSync(path.join(root, "docs/feature-map.json"), "utf8"));
const feature = (id) => featureMap.features.find((item) => item.id === id);
const ORDER = CHECKS;

function parseArgs(argv) {
  const opts = { base: "https://winegis.com", out: path.join(root, "artifacts/verify"), video: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--video") opts.video = true;
    else if (arg === "--base") opts.base = argv[++i] ?? "";
    else if (arg === "--out") opts.out = path.resolve(argv[++i] ?? "");
    else if (arg === "--only") opts.only = (argv[++i] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
    else if (/^https?:\/\//.test(arg)) opts.base = arg;
    else throw new Error(`Unknown argument ${arg}. Use --help.`);
  }
  opts.base = opts.base.replace(/\/$/, "");
  return opts;
}

function enabled(only, check) {
  if (!only) return true;
  if (only.includes(check)) return true;
  if (check === "regions" && only.some((item) => item.startsWith("region:"))) return true;
  if (check === "pages" && only.some((item) => item.startsWith("page:"))) return true;
  if (check === "guides" && only.some((item) => item.startsWith("guide:"))) return true;
  return false;
}

function subset(only, prefix) {
  if (!only) return null;
  const picked = only.filter((item) => item.startsWith(prefix)).map((item) => item.slice(prefix.length));
  return picked.length ? new Set(picked) : null;
}

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const candidate of ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"]) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

function shotName(name) {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-|-$/g, "").slice(0, 90) || "shot";
}

const THIRD_PARTY = /google-analytics|googletagmanager|googleadservices|doubleclick|gstatic\.com|bzrcdn\.openai|openai\.com/i;
const TILE = /\/tiles\/|\.pbf|\.mvt|pmtiles|geopf\.fr|arcgisonline|usgs\.gov|openstreetmap|cartocdn|fonts\.gstatic/i;

function classify(text, url = "") {
  const blob = `${text} ${url}`;
  if (/GPU stall|ResizeObserver loop/i.test(blob)) return "benign";
  if (THIRD_PARTY.test(blob)) return "third-party";
  if (TILE.test(blob) || /glyph|sprite/i.test(blob)) return "tile";
  return "";
}

async function installHooks(context) {
  await context.addInitScript(() => {
    try {
      localStorage.setItem("winegis.guide.v1", "done");
      localStorage.setItem("winegis.language", "en");
    } catch { /* private mode still runs */ }
    window.__verifyMapErrors = [];
    const hook = () => {
      const map = window.__map;
      if (!map || map.__verifyHooked) return;
      map.__verifyHooked = true;
      map.on("error", (event) => {
        const message = event && event.error && event.error.message ? String(event.error.message) : "map error";
        window.__verifyMapErrors.push({ tile: Boolean(event && event.tile), message: message.slice(0, 300) });
      });
    };
    setInterval(hook, 100);
  });
}

function watch(page, base, state) {
  const origin = new URL(base).origin;
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    const url = msg.location()?.url || "";
    const kind = classify(text, url);
    if (kind) state.notes.push(`${kind}: ${text.slice(0, 180)}`);
    else state.problems.push(`console: ${text.slice(0, 300)}`);
  });
  page.on("pageerror", (error) => {
    const text = error.message || String(error);
    if (classify(text)) state.notes.push(`third-party pageerror: ${text.slice(0, 180)}`);
    else state.problems.push(`pageerror: ${text.slice(0, 300)}`);
  });
  page.on("response", (response) => {
    let url;
    try { url = new URL(response.url()); } catch { return; }
    if (url.origin !== origin || response.status() < 500) return;
    const line = `${response.status()} ${url.pathname}`;
    if (TILE.test(url.pathname)) state.notes.push(line);
    else state.problems.push(line);
  });
}

async function mapErrors(page) {
  return page.evaluate(() => {
    const all = window.__verifyMapErrors || [];
    window.__verifyMapErrors = [];
    return all;
  }).catch(() => []);
}

function assertClean(state, errors) {
  const hard = errors.filter((error) => !error.tile && !/glyph|sprite|font/i.test(error.message));
  for (const error of hard) state.problems.push(`map: ${error.message}`);
  const found = state.problems.splice(0, state.problems.length);
  if (found.length) throw new Error(found.slice(0, 6).join(" | "));
}

async function open(page, base, urlPath) {
  const response = await page.goto(base + urlPath, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!response) throw new Error(`no response for ${urlPath}`);
  if (response.status() >= 400) throw new Error(`HTTP ${response.status()} for ${urlPath}`);
}

function mapReady() {
  const map = window.__map;
  const canvas = document.querySelector(".maplibregl-canvas");
  if (!map || !canvas || document.querySelector(".map-webgl-fallback")) return false;
  const box = canvas.getBoundingClientRect();
  if (box.width < 80 || box.height < 80 || !map.getStyle()?.layers?.length) return false;
  // Style alone still screenshots a black canvas. Idle means the current view's tiles have painted.
  return Boolean(map.loaded() && map.areTilesLoaded() && !map.isMoving());
}

async function waitForMap(page) {
  await page.waitForFunction(mapReady, null, { timeout: 60000 });
}

async function screenshot(page, dir, name) {
  const file = path.join(dir, `${shotName(name)}.png`);
  await page.screenshot({ path: file });
  return file;
}

async function assertHead(page, urlPath) {
  const expected = featureMap.canonical_origin + urlPath;
  const title = await page.title();
  const description = await page.locator('meta[name="description"]').first().getAttribute("content");
  const canonical = await page.locator('link[rel="canonical"]').first().getAttribute("href");
  const ogTitle = await page.locator('meta[property="og:title"]').first().getAttribute("content");
  const ogDescription = await page.locator('meta[property="og:description"]').first().getAttribute("content");
  const ogUrl = await page.locator('meta[property="og:url"]').first().getAttribute("content");
  if (!title || title.trim().length < 5) throw new Error(`missing title on ${urlPath}`);
  if (!description || description.trim().length < 10) throw new Error(`missing meta description on ${urlPath}`);
  if (canonical !== expected) throw new Error(`canonical ${canonical} on ${urlPath}`);
  if (!ogTitle || !ogDescription) throw new Error(`missing Open Graph tags on ${urlPath}`);
  if (ogUrl !== expected) throw new Error(`og:url ${ogUrl} on ${urlPath}`);
}

async function runSearch(page, spec, dir) {
  const input = page.locator(spec.selectors.input);
  await input.click();
  await input.fill("");
  await input.fill(spec.query);
  await page.locator(spec.selectors.results).first().waitFor({ timeout: 20000 });
  await input.press("Enter");
  const heading = page.locator(spec.selectors.heading).filter({ hasText: spec.expect_heading });
  await heading.waitFor({ timeout: 20000 });
  await screenshot(page, dir, "search");
  if (spec.selectors.close) await page.locator(spec.selectors.close).first().click();
  await heading.waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
}

export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.help) {
    console.log(`Usage: node web/scripts/verify.mjs [--base URL] [--out DIR] [--video] [--only map,region:burgundy]

Default base is https://winegis.com. Checks come from docs/feature-map.json.
Artifacts: artifacts/verify/ (screenshots, summary.json, optional walkthrough.webm).`);
    return 0;
  }
  mkdirSync(opts.out, { recursive: true });
  for (const name of readdirSync(opts.out)) {
    if (/\.(png|json|webm|mp4)$/.test(name)) rmSync(path.join(opts.out, name));
  }

  const results = [];
  const state = { problems: [], notes: [] };
  const record = async (name, fn) => {
    state.problems.length = 0;
    const started = Date.now();
    try {
      const detail = (await fn()) || "";
      const ms = Date.now() - started;
      results.push({ name, ok: true, ms, detail });
      console.log(`PASS  ${name}  ${ms}ms${detail ? `  ${detail}` : ""}`);
    } catch (error) {
      const ms = Date.now() - started;
      const message = error instanceof Error ? error.message : String(error);
      let screenshotPath = "";
      results.push({ name, ok: false, ms, detail: message, screenshot: screenshotPath });
      console.error(`FAIL  ${name}  ${message}`);
      return message;
    }
  };
  const failShot = async (page, name) => {
    try {
      const file = await screenshot(page, opts.out, `fail-${name}`);
      const last = results[results.length - 1];
      if (last && !last.ok) last.screenshot = file;
    } catch { /* the page may already be gone */ }
  };

  const executablePath = chromePath();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: ["--ignore-gpu-blocklist", "--enable-webgl", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
  } catch (error) {
    const hint = executablePath
      ? `Could not launch ${executablePath}.`
      : "Could not launch Playwright Chromium. Install Google Chrome or run: npx --prefix web playwright install chromium";
    console.error(`FAIL  browser  ${hint} ${error instanceof Error ? error.message : error}`);
    return 1;
  }

  const desktop = featureMap.viewports.desktop;
  const context = await browser.newContext({
    viewport: desktop,
    locale: "en-US",
    deviceScaleFactor: 1,
    ...(opts.video ? { recordVideo: { dir: opts.out, size: desktop } } : {}),
  });
  await installHooks(context);
  const page = await context.newPage();
  watch(page, opts.base, state);
  page.setDefaultTimeout(20000);
  let video = null;
  if (opts.video) video = page.video();

  const checks = {
    async map() {
      const spec = feature("map");
      await open(page, opts.base, spec.url);
      await waitForMap(page);
      await page.locator(spec.selectors.search).waitFor();
      await page.locator(spec.selectors.regions).waitFor();
      assertClean(state, await mapErrors(page));
      await screenshot(page, opts.out, "map");
      return spec.url;
    },
    async layers() {
      const spec = feature("layers");
      if (!page.url().includes("debug")) await open(page, opts.base, spec.url);
      await waitForMap(page);
      await page.locator(spec.selectors.button).click();
      await page.locator(spec.selectors.card).waitFor();
      await page.locator(`${spec.selectors.card} [role=radiogroup]`).first().waitFor();
      await screenshot(page, opts.out, "layers");
      await page.locator(spec.selectors.button).click();
      await page.locator(spec.selectors.card).waitFor({ state: "hidden" });
      assertClean(state, await mapErrors(page));
    },
    async language() {
      const spec = feature("language");
      await page.locator(spec.selectors.switcher).waitFor();
      const english = spec.english_label;
      await page.waitForFunction((label) => document.querySelector("input[type='search']")?.getAttribute("aria-label") === label, english);
      await page.locator(spec.selectors.switcher).click();
      await page.getByRole("menuitemradio", { name: "日本語" }).click();
      await page.waitForFunction((label) => {
        const value = document.querySelector("input[type='search']")?.getAttribute("aria-label");
        return Boolean(value && value !== label);
      }, english);
      await screenshot(page, opts.out, "language-ja");
      await page.locator(spec.selectors.switcher).click();
      await page.getByRole("menuitemradio", { name: "English" }).click();
      await page.waitForFunction((label) => document.querySelector("input[type='search']")?.getAttribute("aria-label") === label, english);
      assertClean(state, await mapErrors(page));
    },
    async explorer() {
      const spec = feature("explorer");
      await page.locator(spec.selectors.open).click();
      await page.locator(spec.selectors.drawer).waitFor();
      await page.locator(spec.selectors.sidebar).waitFor();
      await screenshot(page, opts.out, "explorer");
      await page.locator(spec.selectors.close).click();
      await page.locator(spec.selectors.drawer).waitFor({ state: "hidden" });
      assertClean(state, await mapErrors(page));
    },
    async regions() {
      const picked = subset(opts.only, "region:");
      if (picked) {
        for (const id of picked) if (!featureMap.regions.some((region) => region.id === id)) throw new Error(`unknown region ${id}`);
      }
      const regions = featureMap.regions.filter((region) => !picked || picked.has(region.id));
      for (const region of regions) {
        await record(`region ${region.id}`, async () => {
          await open(page, opts.base, `/?lang=en&region=${encodeURIComponent(region.id)}&debug`);
          try {
            await page.waitForFunction(({ label, box }) => {
              const map = window.__map;
              const canvas = document.querySelector(".maplibregl-canvas");
              if (!map || !canvas || document.querySelector(".map-webgl-fallback")) return false;
              const rect = canvas.getBoundingClientRect();
              if (rect.width < 80 || rect.height < 80 || !map.getStyle()?.layers?.length) return false;
              if (!map.loaded() || !map.areTilesLoaded() || map.isMoving()) return false;
              const center = map.getCenter();
              const trigger = document.querySelector(".region-trigger");
              const inside = center.lng >= box[0] && center.lng <= box[2] && center.lat >= box[1] && center.lat <= box[3];
              return inside && trigger?.textContent?.trim() === label;
            }, { label: region.label_en, box: region.box }, { timeout: 60000 });
          } catch (error) {
            const debug = await page.evaluate(() => {
              const map = window.__map;
              const center = map?.getCenter();
              const trigger = document.querySelector(".region-trigger");
              return { region: trigger?.textContent?.trim() || "", center: center ? [center.lng, center.lat] : null, fallback: Boolean(document.querySelector(".map-webgl-fallback")) };
            }).catch(() => ({}));
            throw new Error(`${error instanceof Error ? error.message : error} ${JSON.stringify(debug)}`);
          }
          assertClean(state, await mapErrors(page));
          await screenshot(page, opts.out, `region-${region.id}`);
          return region.label_en;
        });
        if (!results[results.length - 1]?.ok) await failShot(page, `region-${region.id}`);
      }
    },
    async basin() {
      const spec = feature("lr-basin");
      await open(page, opts.base, spec.url);
      await waitForMap(page);
      await page.evaluate(() => { window.__map.jumpTo({center:[3,43.02],zoom:8}); });
      await page.waitForFunction(() => {
        const names = window.__map.queryRenderedFeatures({layers:["france-overview-label"]}).map(f => f.properties.region);
        return names.includes("languedoc") && names.includes("roussillon");
      });
      await page.evaluate(() => { window.__map.jumpTo({center:[3.3,43.4],zoom:10.2}); });
      await page.waitForFunction(() => {
        const map = window.__map;
        return map.queryRenderedFeatures({layers:["france-label"]}).length > 0;
      });
      // Check at the former label anchor so the relevant source tile is loaded.
      await page.evaluate(() => { window.__map.jumpTo({center:[3.7,44.05],zoom:10}); });
      await page.waitForFunction(() => {
        const map = window.__map;
        return map.isSourceLoaded("lr-basin") && map.querySourceFeatures("lr-basin").length > 0;
      });
      const basinFeatures = await page.evaluate(() => window.__map.querySourceFeatures("lr-basin").map(f => f.geometry.type));
      if (!basinFeatures.length || basinFeatures.includes("Point")) throw new Error("Expected basin geometry without a separate label point");
      await page.evaluate(() => { window.__map.jumpTo({center:[3.3,43.4],zoom:10}); });
      await page.locator(spec.selectors.legend).filter({ hasText: spec.expect_text }).first().waitFor();
      const paint = await page.evaluate((layerId) => {
        const map = window.__map;
        const layer = map && map.getLayer(layerId);
        if (!layer) return null;
        return {
          minzoom: layer.minzoom,
          color: map.getPaintProperty(layerId, "line-color"),
          width: map.getPaintProperty(layerId, "line-width"),
          dash: map.getPaintProperty(layerId, "line-dasharray"),
        };
      }, spec.selectors.layer);
      if (!paint) throw new Error("basin outline layer is missing");
      if (paint.color !== "#e8bf69") throw new Error(`basin line color ${paint.color}`);
      if (paint.minzoom !== 10 || paint.width !== 2) throw new Error(`basin line stage ${JSON.stringify(paint)}`);
      if (JSON.stringify(paint.dash) === JSON.stringify([3, 2])) throw new Error("basin line is dashed");
      await screenshot(page, opts.out, "lr-basin");
      assertClean(state, await mapErrors(page));
    },
    async story() {
      const spec = feature("story");
      await open(page, opts.base, spec.url);
      await waitForMap(page);
      const group = page.locator(spec.selectors.group);
      await group.waitFor();
      await group.getByRole("button", { name: spec.selectors.tour }).click();
      await page.locator(spec.selectors.tour_card).waitFor();
      await screenshot(page, opts.out, "story-tour");
      await group.getByRole("button", { name: spec.selectors.history }).click();
      await page.locator(spec.selectors.history_card).waitFor();
      await screenshot(page, opts.out, "story-history");
      await group.getByRole("button", { name: spec.selectors.history }).click();
      assertClean(state, await mapErrors(page));
    },
    async terrain() {
      const spec = feature("terrain");
      await open(page, opts.base, spec.url);
      await waitForMap(page);
      const button = page.locator(spec.selectors.button);
      await button.waitFor();
      await button.click();
      await page.waitForFunction(() => window.__map?.getPitch?.() > 10, null, { timeout: 20000 });
      await page.waitForTimeout(600);
      await screenshot(page, opts.out, "terrain-3d");
      await button.click();
      await page.waitForFunction(() => window.__map?.getPitch?.() < 5, null, { timeout: 20000 });
      assertClean(state, await mapErrors(page));
    },
    async search() {
      const spec = feature("search");
      await open(page, opts.base, spec.url);
      await waitForMap(page);
      await runSearch(page, spec, opts.out);
      assertClean(state, await mapErrors(page));
      return `${spec.expect_heading} (place-panel)`;
    },
    async pages() {
      const picked = subset(opts.only, "page:");
      const pages = featureMap.pages.filter((item) => !picked || picked.has(item.path));
      for (const item of pages) {
        await record(`page ${item.path}`, async () => {
          await open(page, opts.base, item.path);
          await page.locator("h1").filter({ hasText: item.h1 }).first().waitFor();
          if (item.selector) await page.locator(item.selector).first().waitFor();
          await assertHead(page, item.path);
          assertClean(state, []);
          await screenshot(page, opts.out, `page-${item.path}`);
          return item.h1;
        });
        if (!results[results.length - 1]?.ok) await failShot(page, `page-${item.path}`);
      }
    },
    async guides() {
      const picked = subset(opts.only, "guide:");
      const guides = [
        ...featureMap.regions.map((region) => ({ id: region.guide_slug, path: `/en/regions/${region.guide_slug}`, h1_includes: "" })),
        ...featureMap.samples,
      ].filter((item) => !picked || picked.has(item.path) || picked.has(item.id));
      const spec = feature("guide-pages");
      let shot = false;
      for (const item of guides) {
        await record(`guide ${item.path}`, async () => {
          await open(page, opts.base, item.path);
          const heading = page.locator(spec.selectors.heading).first();
          await heading.waitFor();
          const text = (await heading.textContent())?.trim() || "";
          if (text.length < 3) throw new Error("empty h1");
          if (item.h1_includes && !text.includes(item.h1_includes)) throw new Error(`h1 ${text}`);
          await page.locator(spec.selectors.map_link).waitFor();
          await assertHead(page, item.path);
          assertClean(state, []);
          if (!shot) {
            await screenshot(page, opts.out, "guide");
            shot = true;
          }
          return text;
        });
        if (!results[results.length - 1]?.ok) await failShot(page, `guide-${item.id}`);
      }
    },
    async mobile() {
      const spec = feature("mobile");
      const mobileContext = await browser.newContext({ viewport: featureMap.viewports.mobile, locale: "en-US", deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await installHooks(mobileContext);
      const mobile = await mobileContext.newPage();
      const mobileState = { problems: [], notes: [] };
      watch(mobile, opts.base, mobileState);
      try {
        await open(mobile, opts.base, spec.url);
        await waitForMap(mobile);
        await mobile.locator(spec.selectors.explore).click();
        await mobile.locator(spec.selectors.sheet).waitFor();
        const canvas = mobile.locator(spec.selectors.canvas);
        const box = await canvas.boundingBox();
        if (!box || box.width < 80 || box.height < 80) throw new Error("map canvas is missing on mobile");
        if (await mobile.locator(spec.selectors.fallback).count()) throw new Error("WebGL fallback on mobile");
        assertClean(mobileState, await mapErrors(mobile));
        await screenshot(mobile, opts.out, "mobile");
      } finally {
        await mobileContext.close();
      }
    },
    async version() {
      const response = await fetch(`${opts.base}/api/version`, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status} for /api/version`);
      const cache = response.headers.get("cache-control") || "";
      if (!/no-store/i.test(cache)) throw new Error(`Cache-Control ${cache || "(missing)"}`);
      const body = await response.json();
      for (const key of ["commit", "built_at", "data_version"]) {
        if (typeof body[key] !== "string") throw new Error(`missing ${key}`);
      }
      if (!body.commit) throw new Error("empty commit");
      return body.commit.slice(0, 12);
    },
    async source() {
      for (const spec of featureMap.features.filter((item) => item.check === "source")) {
        const file = path.join(root, spec.source_file);
        const text = readFileSync(file, "utf8");
        if (!text.includes(spec.source_contains)) throw new Error(`${spec.source_file} no longer contains ${spec.source_contains}`);
      }
    },
  };

  console.log(`WineGIS verify  ${opts.base}`);
  console.log(`browser  ${executablePath || "playwright chromium"}`);
  for (const check of ORDER) {
    if (!enabled(opts.only, check)) continue;
    try {
      if (check === "regions" || check === "pages" || check === "guides") await checks[check]();
      else {
        await record(check, () => checks[check]());
        if (!results[results.length - 1]?.ok) await failShot(page, check);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      results.push({ name: check, ok: false, ms: 0, detail: message });
      console.error(`FAIL  ${check}  ${message}`);
      await failShot(page, check);
    }
  }

  const videoPath = video ? video.path() : null;
  await context.close();
  await browser.close();
  if (videoPath) {
    try {
      const saved = await videoPath;
      const target = path.join(opts.out, "walkthrough.webm");
      if (saved && saved !== target) renameSync(saved, target);
    } catch (error) {
      console.error(`video  ${error instanceof Error ? error.message : error}`);
    }
  }

  const passed = results.filter((item) => item.ok).length;
  const failed = results.length - passed;
  const uniqueNotes = [...new Set(state.notes)].slice(0, 12);
  const summary = { base: opts.base, passed, failed, ok: failed === 0, results, notes: uniqueNotes };
  writeFileSync(path.join(opts.out, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(`${passed} passed, ${failed} failed`);
  console.log(`artifacts  ${opts.out}`);
  if (uniqueNotes.length) console.log(`notes  ${uniqueNotes.length} ignored tile or third-party message(s); see summary.json`);
  return failed === 0 ? 0 : 1;
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === entry) {
  main().then((code) => process.exit(code ?? 0)).catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
}

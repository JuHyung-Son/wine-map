import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = new URL("../../.tmp/shots/", import.meta.url).pathname;
await mkdir(shots, { recursive: true });
const browser = await launch();
try {
  for (const mobile of [false, true]) {
    for (const lang of ["ko", "en", "ja"]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 } });
      await page.route(/google-analytics\.com|googletagmanager\.com|analytics\.google\.com/, route => route.abort());
      const versionResponse = await page.request.get(base + "/api/version");
      assert.equal(versionResponse.status(), 200);
      assert.match(versionResponse.headers()["cache-control"], /no-store/);
      const version = await versionResponse.json();
      assert.equal(typeof version.commit, "string");
      assert.ok(version.commit.length > 0);
      assert.equal(typeof version.data_version, "string");
      const errors = [];
      page.on("pageerror", e => errors.push(String(e)));
      const label = { ko: "업데이트 내역", en: "Release notes", ja: "リリースノート" }[lang];
      await page.goto(base + "/?lang=" + lang);
      if (mobile) await page.locator(".search-bar > button").first().click();
      await page.locator(".help-btn").click();
      await page.getByRole("menuitem", { name: label }).click();
      await page.locator(".release-note").first().waitFor();
      await page.locator('.site-foot a[href="/api/version"]').waitFor();
      assert.equal(await page.locator('.site-foot a[href="/api/version"] code').textContent(), version.commit.slice(0, 12));
      assert.equal(await page.locator("h1").textContent(), label);
      assert.equal(await page.locator("article time").first().getAttribute("datetime"), "2026-11-12");
      assert.equal(await page.locator(".release-note").count(), 10);
      assert.equal(await page.locator(".release-note").first().locator("li").count(), 3);
      assert.equal(await page.locator('.page-top [aria-current="page"]').textContent(), label);
      assert.equal(await page.locator('.site-foot a[href="/releases"]').textContent(), label);
      assert.doesNotMatch(await page.locator(".release-note").first().innerText(), /배포 전|not yet deployed/);
      if (lang !== "ko") assert.doesNotMatch(await page.locator("main").innerText(), /[가-힣]/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.reload();
      await page.locator(".release-note").first().waitFor();
      assert.equal(await page.locator("h1").textContent(), label);
      await page.screenshot({ path: shots + `releases-${lang}-${mobile ? "mobile" : "desktop"}.png`, fullPage: true });
      await page.locator(`.page-top nav a[href="/?lang=${lang}"]`).click();
      if (mobile) await page.locator(".search-bar > button").first().click();
      await page.locator(".help-btn").waitFor();
      assert.equal(new URL(page.url()).pathname, "/");
      assert.deepEqual(errors, []);
      await page.close();
    }
  }
  console.log("PASS: release notes menu, footer, content, reload, map return, KO/EN/JA, desktop/mobile");
} finally { await browser.close(); }

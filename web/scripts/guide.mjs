// Checks the first-visit tour, the ? menu, the pages and the contact form.
//   CHROME=... node scripts/guide.mjs   (server on :8090, started with
//   -contact-dir pointing at CONTACT_DIR)
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { launch } from "./browser.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:8090";
const SHOTS = new URL("../../.tmp/shots/", import.meta.url).pathname;
const CONTACT_DIR = process.env.CONTACT_DIR;
const browser = await launch();
const r = { errors: [] };
const watch = (page) => {
  page.on("pageerror", (e) => r.errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/geopf|\/ign\//.test(m.text()) && r.errors.push(m.text()));
};

// 1. first visit: the welcome card, then every step
const ctx = await browser.newContext({ tour: true, viewport: { width: 1360, height: 860 } });
let page = await ctx.newPage();
watch(page);
await page.goto(BASE);
await page.waitForSelector(".coach-tip", { timeout: 30000 });
r.welcome = await page.locator("#coach-title").textContent();
await page.screenshot({ path: SHOTS + "46-guide-welcome.png" });
await page.getByRole("button", { name: "안내 시작" }).click();
r.steps = [];
const total = Number((await page.locator(".coach-count").textContent()).split("/").at(-1).trim());
for (let i = 1; i <= total; i++) {
  await page.waitForTimeout(350);
  const title = await page.locator("#coach-title").textContent();
  const hole = await page.locator(".coach-hole").count();
  // the tip must stay inside the window
  const box = await page.locator(".coach-tip").boundingBox();
  const inside = box.x >= 0 && box.y >= 0 && box.x + box.width <= 1360 && box.y + box.height <= 860;
  r.steps.push({ title, hole, inside });
  if (i === 1) await page.screenshot({ path: SHOTS + "47-guide-search.png" });
  if (i === 4) await page.screenshot({ path: SHOTS + "48-guide-layers.png" });
  if (i < total) await page.getByRole("button", { name: "다음" }).click();
}
for (const title of ["사진 저장", "장면 저장과 공유", "영상 제작"]) assert.ok(r.steps.some(s => s.title === title));
r.lastButton = await page.locator(".coach-actions .btn.primary").textContent();
await page.keyboard.press("Escape");
r.closedByEsc = (await page.locator(".coach").count()) === 0;
r.stored = await page.evaluate(() => localStorage.getItem("winegis.guide.v1"));
await page.reload();
await page.waitForSelector(".region-chips .chip", { timeout: 30000 });
await page.waitForTimeout(800);
r.notAgain = (await page.locator(".coach").count()) === 0;

// 2. the ? menu starts it again; 건너뛰기 ends it
await page.click(".help-btn");
r.menu = await page.locator(".help-menu [role=menuitem]").allTextContents();
await page.getByRole("menuitem", { name: "둘러보기 안내" }).click();
await page.waitForSelector(".coach-tip");
await page.getByRole("button", { name: "건너뛰기" }).click();
r.skipped = (await page.locator(".coach").count()) === 0;

// ?guide=1 (the guide page button) starts it and leaves the URL clean
await page.goto(BASE + "/?guide=1");
await page.waitForSelector(".coach-tip", { timeout: 30000 });
r.guideParam = true;
r.urlClean = !page.url().includes("guide");
await page.keyboard.press("Escape");

// 3. pages
r.pages = {};
for (const [path, shot] of [
  ["/guide", "49-page-guide.png"],
  ["/about", "50-page-about.png"],
  ["/privacy", "51-page-privacy.png"],
]) {
  await page.goto(BASE + path);
  await page.waitForSelector(".site-foot");
  await page.waitForTimeout(300);
  r.pages[path] = {
    title: await page.title(),
    h1: await page.locator("h1").textContent(),
    footer: (await page.locator(".site-foot-id").textContent()).trim(),
    scrolls: await page.evaluate(() => document.scrollingElement.scrollHeight > innerHeight),
  };
  await page.screenshot({ path: SHOTS + shot, fullPage: path !== "/about" ? false : true });
}
await page.goto(BASE + "/about#sources");
await page.waitForTimeout(400);
r.anchor = await page.evaluate(() => Math.round(document.getElementById("sources").getBoundingClientRect().top));

// 4. contact form
await page.goto(BASE + "/contact?from=%2F");
await page.waitForSelector("textarea");
r.sendDisabled = await page.getByRole("button", { name: "보내기" }).isDisabled();
await page.fill("textarea", "guide.mjs 테스트 문의입니다.");
await page.fill('input[type="email"]', "not-an-email");
await page.check(".check input");
// the browser's own email check blocks the bad address first
await page.getByRole("button", { name: "보내기" }).click();
r.badEmailBlocked = (await page.locator(".notice.ok").count()) === 0;
await page.fill('input[type="email"]', "tester@example.com");
await page.screenshot({ path: SHOTS + "52-page-contact.png" });
await page.getByRole("button", { name: "보내기" }).click();
await page.waitForSelector(".notice.ok", { timeout: 5000 });
r.sent = await page.locator(".notice.ok").textContent();
if (CONTACT_DIR && existsSync(CONTACT_DIR)) {
  const files = readdirSync(CONTACT_DIR).filter((f) => f.endsWith(".json"));
  const last = files.sort().at(-1);
  r.spooled = last ? JSON.parse(readFileSync(CONTACT_DIR + "/" + last, "utf8")) : null;
}
// server-side message for a rejected request (a fresh page: its 400 is expected)
const probe = await ctx.newPage();
await probe.goto(BASE + "/privacy");
const api = await probe.evaluate(async () => {
  const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"kind":"x","message":"y"}' });
  return [res.status, await res.json()];
});
r.apiReject = api;
await ctx.close();

// 5. phone: the tour card sits at the bottom
const phone = await browser.newContext({ tour: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
page = await phone.newPage();
watch(page);
await page.goto(BASE);
await page.waitForSelector(".coach-tip", { timeout: 30000 });
await page.getByRole("button", { name: "안내 시작" }).click();
await page.waitForTimeout(400);
const pb = await page.locator(".coach-tip").boundingBox();
r.phoneTip = { x: Math.round(pb.x), y: Math.round(pb.y), w: Math.round(pb.width), h: Math.round(pb.height) };
r.phoneHole = await page.locator(".coach-hole").boundingBox();
await page.screenshot({ path: SHOTS + "53-guide-phone.png" });
await phone.close();

await browser.close();
console.log(JSON.stringify(r, null, 1));
const bad = r.errors.length || !r.closedByEsc || !r.notAgain || !r.skipped || !r.urlClean || r.stored !== "done" || r.steps.some((s) => !s.inside);
process.exit(bad ? 1 : 0);

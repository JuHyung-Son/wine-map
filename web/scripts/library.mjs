// Local checks for sharing, favorites and history; no server writes.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
const errors = [];
const idle = page => page.waitForFunction(() => window.__map && !window.__map.isMoving());
const init = async (page, url = base + "/?debug") => {
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url); await page.waitForFunction(() => !!window.__map);
};
const search = async (page, query, label) => {
  const input = page.locator('input[role="combobox"]');
  await input.fill(query);
  if (query === "bonnes-mares") { await page.locator("#search-results").waitFor(); await page.waitForTimeout(350); await input.press("Enter"); }
  else await page.locator("#search-results").getByText(label, { exact: true }).click();
  await page.locator(".item-actions").waitFor(); await idle(page);
};
try {
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { window.__copied = text; } }, configurable: true }));
  const page = await ctx.newPage();
  await init(page);
  await search(page, "bonnes-mares", "Bonnes-Mares");
  await page.locator(".item-actions").getByRole("button", { name: "☆ 저장", exact: true }).click();
  assert.equal(await page.locator(".item-actions [aria-pressed]").getAttribute("aria-pressed"), "true");
  await page.evaluate(() => window.__map.jumpTo({ center: [4.96, 47.19], zoom: 13.2, bearing: 18, pitch: 35 }));
  await page.locator(".item-actions").getByText("링크 복사", { exact: true }).click();
  await page.getByRole("status").filter({ hasText: "링크를 복사했습니다." }).waitFor();
  const shared = await page.evaluate(() => window.__copied);
  assert.ok(!shared.includes("debug"));
  assert.ok(shared.includes("kind=climat"));
  const fresh = await browser.newContext({ locale: "en-US", tour: true });
  const recipient = await fresh.newPage();
  await init(recipient, shared + "&debug");
  await recipient.locator(".place h2").filter({ hasText: "Bonnes-Mares" }).waitFor();
  await idle(recipient);
  assert.equal(await recipient.locator("html").getAttribute("lang"), "ko");
  assert.equal(await recipient.locator(".item-actions [aria-pressed]").getAttribute("aria-pressed"), "false");
  const camera = await recipient.evaluate(() => ({ center: window.__map.getCenter().toArray(), zoom: window.__map.getZoom(), bearing: window.__map.getBearing(), pitch: window.__map.getPitch() }));
  assert.ok(Math.abs(camera.center[0] - 4.96) < .0001, JSON.stringify(camera));
  assert.ok(Math.abs(camera.zoom - 13.2) < .001);
  assert.ok(Math.abs(camera.pitch - 35) < .001);
  assert.equal(await recipient.locator(".coach").count(), 0);
  await recipient.close(); await fresh.close();
  const bx = await (await fetch(base + "/api/bordeaux")).json();
  const producers = await (await fetch(base + "/api/producers")).json();
  const estateProducer = producers.find(p => p.estate);
  const samples = [
    ["/?debug&lang=en&kind=chateau&id=" + encodeURIComponent(bx.chateaux[0].id), bx.chateaux[0].name],
    ["/?debug&lang=en&kind=producer&id=" + encodeURIComponent(estateProducer.id), estateProducer.name],
    ["/?debug&lang=en&kind=producer&id=domaine-cecile-tremblay", "Cécile Tremblay"],
    ["/?debug&lang=en&kind=climat&id=bonnes-mares&terrain=1&view=4.96,47.19,13.2,18,55", "Bonnes-Mares"],
  ];
  for (const [url, title] of samples) {
    const sampleCtx = await browser.newContext();
    const sample = await sampleCtx.newPage();
    await init(sample, base + url);
    await sample.locator(".place h2").filter({ hasText: title }).waitFor();
    await idle(sample);
    if (url.includes("terrain=1")) {
      await sample.waitForFunction(() => !!window.__map.getTerrain());
      assert.ok(Math.abs(await sample.evaluate(() => window.__map.getPitch()) - 55) < .001);
    }
    if (await sample.locator(".item-actions [aria-pressed]").getAttribute("aria-pressed") === "false") await sample.locator(".item-actions [aria-pressed]").click();
    await sample.locator(".search .icon-btn").first().click();
    await sample.locator(".library").getByRole("button", { name: "Saved items", exact: true }).waitFor();
    assert.ok(await sample.locator(".library-open").filter({ hasText: title }).count() > 0);
    await sample.close();
    await sampleCtx.close();
  }

  await page.reload(); await page.waitForFunction(() => !!window.__map);
  await page.getByRole("button", { name: "탐색 메뉴 열기" }).click();
  await page.locator(".library-open").filter({ hasText: "Bonnes-Mares" }).click();
  await page.locator(".place h2").filter({ hasText: "Bonnes-Mares" }).waitFor();
  assert.equal(await page.locator(".item-actions [aria-pressed]").getAttribute("aria-pressed"), "true");
  await search(page, "Cecile Tremblay", "Domaine Cécile Tremblay");
  await page.locator(".place h2").filter({ hasText: "Cécile Tremblay" }).waitFor();
  await page.locator(".place .cuvees button").filter({ hasText: "Chapelle-Chambertin" }).click();
  await page.locator(".place h2").filter({ hasText: "Chapelle-Chambertin" }).waitFor();
  await idle(page);
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.locator(".item-actions").getByText("Copy link", { exact: true }).click();
  const wineURL = await page.evaluate(() => window.__copied);
  assert.ok(wineURL.includes("kind=wine"));
  const winePage = await ctx.newPage();
  await init(winePage, wineURL + "&debug");
  await winePage.locator(".place h2").filter({ hasText: "Chapelle-Chambertin" }).waitFor();
  await idle(winePage);
  const expected = new URL(wineURL).searchParams.get("view").split(",").map(Number);
  const actual = await winePage.evaluate(() => [...window.__map.getCenter().toArray(), window.__map.getZoom(), window.__map.getBearing(), window.__map.getPitch()]);
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < .001, JSON.stringify({ expected, actual })));
  await winePage.close();
  await page.getByRole("button", { name: "한국어", exact: true }).click();
  await page.getByRole("button", { name: "탐색 메뉴 열기" }).click();
  await page.locator(".library").getByText("최근 본 항목", { exact: true }).click();
  assert.ok(await page.locator(".library-open").count() >= 3);
  await page.locator(".library").getByText("최근 기록 전체 삭제", { exact: true }).click();
  assert.equal(await page.locator(".library-open").count(), 0);
  await page.locator(".library").getByText("즐겨찾기", { exact: true }).click();
  assert.equal(await page.locator(".library-open").count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  mkdirSync(".tmp/shots/library", { recursive: true });
  await page.screenshot({ path: ".tmp/shots/library/mobile.png" });
  await page.locator(".library li button[aria-pressed]").click();
  assert.equal(await page.locator(".library-open").count(), 0);
  await page.getByRole("button", { name: "탐색 닫기" }).click();
  await page.locator(".item-actions").getByText("링크 복사", { exact: true }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: ".tmp/shots/library/mobile-detail.png" });

  const bad = await ctx.newPage();
  await init(bad, base + "/?debug&lang=en&kind=climat&id=missing");
  await bad.getByRole("alert").filter({ hasText: "Unable to open this item" }).waitFor();
  await bad.close();
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new Error("disabled"); };
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => { throw new Error("denied"); } }, configurable: true });
  });
  const blockedPage = await blocked.newPage();
  await init(blockedPage, base + "/?debug&lang=en&kind=climat&id=bonnes-mares");
  await blockedPage.locator(".item-actions").getByText("Copy link", { exact: true }).click();
  await blockedPage.getByLabel("Share link", { exact: true }).waitFor();
  await blockedPage.locator(".item-actions").getByText("Browser storage is unavailable. Changes will only last for this session.").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS: share target/camera/language, private favorites, wine deep link, persistence, history clear, mobile, missing target, blocked clipboard/storage");
} finally { await browser.close(); }

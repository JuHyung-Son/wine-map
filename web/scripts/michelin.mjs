// Secondary-source navigation and the newly collected producer catalogues.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
const base = process.argv[2] ?? "http://127.0.0.1:8090";
const browser = await launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`${base}/?debug`);
  await page.waitForFunction(() => Boolean(window.__map));
  const search = page.getByLabel("밭·생산자·뀌베 검색 또는 라벨 해석", { exact: true });
  await search.fill("Cecile Tremblay");
  await page.locator("#search-results").getByText("Domaine Cécile Tremblay", { exact: true }).click();
  await page.locator(".place h2").filter({ hasText: "Cécile Tremblay" }).waitFor();
  assert.match(await page.locator(".place").innerText(), /2차 자료 포함/);
  assert.equal(await page.locator(".place a").filter({ hasText: "공식 사이트" }).count(), 0);
  await page.locator(".place .cuvees button").filter({ hasText: "Chapelle-Chambertin" }).click();
  await page.locator(".place h2").filter({ hasText: "Chapelle-Chambertin" }).waitFor();
  assert.match(await page.locator(".place").innerText(), /현재 판매 여부.*미확인/);
  assert.match(await page.locator(".place").innerText(), /밭 \(AOC\)/);
  await search.fill("Paul Pillot");
  await page.locator("#search-results").getByText("Domaine Paul Pillot", { exact: true }).click();
  await page.locator(".place h2").filter({ hasText: "Paul Pillot" }).waitFor();
  assert.ok(await page.locator(".place .cuvees button").count() > 0);
  assert.equal(await page.getByText("생산자는 등록되어 있지만 뀌베 목록은 아직 수집하지 않았습니다.", { exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS: secondary badge, source link, wine/AOC navigation, collected catalogue, no page errors");
} finally {
  await browser.close();
}

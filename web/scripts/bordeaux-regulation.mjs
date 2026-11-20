// Verify the sourced Pessac-Léognan note in the existing AOC panel.
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "local verification only");
const source = "https://info.agriculture.gouv.fr/boagri/document_administratif-e28efa61-5405-45cc-a24d-28f73e6589f6/telechargement";
const browser = await launch();
try {
  for (const [lang, condition] of [["ko", "별도 협약"], ["en", "subject to an agreement"], ["ja", "協定を結ぶことを条件"]]) {
    const page = await browser.newPage({ viewport: lang === "ja" ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    await page.goto(`${base}/?debug&lang=${lang}&region=bordeaux`);
    await page.waitForFunction(() => !!window.__map);
    const search = page.locator(".search input");
    const result = (name) => page.locator("#search-results").getByRole("button", { name: new RegExp(`^${name}`) }).first();
    await search.fill("Pessac-Léognan");
    await result("Pessac-Léognan").click();
    const place = page.locator(".place");
    await place.getByRole("heading", { name: "Pessac-Léognan", exact: true }).waitFor();
    const provenance = place.locator("section", { has: page.locator(`a[href="${source}"]`) });
    assert.match(await provenance.innerText(), new RegExp(condition));
    assert.match(await provenance.innerText(), /Floréal.*Castets/);
    await page.locator(".place-close").click();
    await search.fill("Margaux");
    await result("Margaux").click();
    await place.getByRole("heading", { name: "Margaux", exact: true }).waitFor();
    assert.equal(await place.locator(`a[href="${source}"]`).count(), 0);
    await page.close();
    console.log(`${lang}: Pessac-Léognan source and AOC scoping verified`);
  }
} finally {
  await browser.close();
}

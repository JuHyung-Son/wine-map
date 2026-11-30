// Read-only, local-only check: a Burgundy producer without catalogued wines
// shows its BIVB appellation list, village AOC, map move and neighbours.
//   CHROME=... node web/scripts/producer-onward.mjs http://127.0.0.1:8097
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const api = async path => (await fetch(`${base}/api/${path}`)).json();
const id = 'domaine-liger-belair-thibault';
const p = await api(`producer/${id}`);
assert.equal(p.wines.length, 0);
assert.ok(p.produced.items.length > 0);
assert.equal(p.village_places[0].id, 'nuits-saint-georges');
const browser = await launch();
const errors = [];
mkdirSync('.tmp/shots/producer-onward', { recursive: true });
try {
  for (const lang of ['ko', 'en', 'ja']) for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/?debug&lang=${lang}&region=burgundy`);
    await page.waitForFunction(() => !!window.__map);
    await page.locator('.search input').fill(p.name);
    await page.locator('#search-results').getByText(p.name, { exact: true }).click();
    await page.locator('.place h2').getByText(p.name, { exact: true }).waitFor();
    const produced = page.locator('[data-testid="produced"]');
    await produced.waitFor();
    assert.equal(await produced.locator('li').count(), p.produced.items.length);
    assert.equal(await page.locator('.place .cuvees li').count(), 0);
    await produced.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.tmp/shots/producer-onward/${lang}-${mobile ? 'mobile' : 'desktop'}-produced.png` });
    const onward = page.locator('[data-testid="producer-onward"]');
    await onward.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.tmp/shots/producer-onward/${lang}-${mobile ? 'mobile' : 'desktop'}-onward.png` });
    if (lang === 'ko' && !mobile) {
      // an appellation in the list opens its place
      await produced.getByRole('button', { name: 'CLOS DE VOUGEOT', exact: true }).click();
      await page.locator('.place h2').getByText('Clos de Vougeot', { exact: true }).waitFor();
    }
    await context.close();
  }
} finally {
  await browser.close();
}
assert.deepEqual(errors, []);
console.log('producer-onward ok');

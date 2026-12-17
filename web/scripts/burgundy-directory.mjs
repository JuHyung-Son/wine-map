// Read-only, local-only verification of the complete reviewed BIVB import.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8097';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const inventory = JSON.parse(readFileSync(new URL('../../docs/burgundy-directory-2026-11-07.json', import.meta.url)));
const additions = inventory.records.filter(r => r.new_producer);
const catalog = JSON.parse(readFileSync(new URL('../../content/producers.json', import.meta.url)));
const byId = new Map(catalog.map(p => [p.id, p]));
const api = async path => {
  const response = await fetch(`${base}/api/${path}`);
  assert.equal(response.status, 200, path);
  return response.json();
};
const list = await api('producers');
const burgundyIds = producers => producers.filter(p => p.region === 'burgundy').map(p => p.id).sort();
assert.deepEqual(burgundyIds(list), burgundyIds(catalog));
for (const row of additions) {
  const p = await api(`producer/${row.producer_id}`);
  assert.equal(p.name, row.new_producer.name);
  const current = byId.get(row.producer_id);
  assert.deepEqual(p.wines.map(w => w.id).sort(), current.wines.map(w => w.id).sort(), p.id);
  if (!current.wines.length) assert.equal(p.profile.text_ko, row.new_producer.profile.text_ko);
  assert.deepEqual(p.lonlat, row.new_producer.lonlat);
}
const browser = await launch();
const errors = [], results = [];
mkdirSync('.tmp/shots/burgundy-directory', { recursive: true });
try {
  for (const lang of ['ko', 'en', 'ja']) for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/?debug&lang=${lang}&region=burgundy`);
    await page.waitForFunction(() => !!window.__map);
    const search = async (query, name) => {
      await page.locator('.search input').fill(query);
      await page.locator('#search-results').getByText(name, { exact: true }).click();
      await page.locator('.place h2').getByText(name, { exact: true }).waitFor();
    };
    for (const id of ['domaine-aline-beaune', 'cave-de-lugny', 'maison-stephane-brocard', 'domaine-guyard-alain']) {
      const producer = additions.find(r => r.producer_id === id).new_producer;
      await search(producer.name, producer.name);
      const text = lang === 'ko' ? producer.profile.text_ko : JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url)))[producer.profile.text_ko];
      await page.getByText(text, { exact: true }).waitFor();
      assert.equal(await page.locator('.place .cuvees li').count(), 0);
      assert.ok(await page.locator('.place a').evaluateAll((links, url) => links.some(a => a.href === url), producer.profile.sources[0].url));
      if (id === 'domaine-guyard-alain') {
        assert.equal(producer.lonlat, null);
        assert.equal(await page.locator('.place .actions button.action').count(), 0);
      } else {
      // The location action is the only button action for a directory-only producer.
      await page.locator('.place .actions button.action').click();
      await page.waitForFunction(() => !window.__map.isMoving() && window.__map.areTilesLoaded(), null, { timeout: 60000 });
      const center = await page.evaluate(() => window.__map.getCenter().toArray());
      assert.ok(Math.abs(center[0] - producer.lonlat[0]) < .02);
      assert.ok(Math.abs(center[1] - producer.lonlat[1]) < .02);
      }
      if (id === 'domaine-aline-beaune') {
        await page.getByText(text, { exact: true }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `.tmp/shots/burgundy-directory/${lang}-${mobile ? 'mobile' : 'desktop'}.png` });
      }
      await page.locator('.place-close').click();
    }
    await page.evaluate(() => window.__map.jumpTo({ center: [4.03, 49.04], zoom: 9 }));
    await page.reload();
    await page.waitForFunction(() => !!window.__map);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    await search('Domaine Aline Beauné', 'Domaine Aline Beauné');
    results.push({ lang, mobile, directoryProducerFlows: 4, reload: true });
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ producerAPIs: additions.length, results, errors }, null, 2));
} finally { await browser.close(); }

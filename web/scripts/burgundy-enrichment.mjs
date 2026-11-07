// Local read-only verification of the 2026-11-06 enrichment.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8097';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'local verification only');
const report = JSON.parse(readFileSync(new URL('../../docs/burgundy-enrichment-2026-11-06.json', import.meta.url)));
const out = '.tmp/shots/burgundy-enrichment';
mkdirSync(out, { recursive: true });
const browser = await launch();
const errors = [], results = [];
try {
  const api = async path => {
    const response = await fetch(`${base}/api/${path}`);
    assert.equal(response.status, 200, path);
    return response.json();
  };
  for (const wine of report.added_wines) {
    assert.equal((await api(`wine/${wine.id}`)).wine.appellation.ref, wine.appellation);
    assert.ok((await api(`climat/${wine.appellation.slice(7)}`)).wines.some(w => w.id === wine.id));
  }
  for (const entry of report.owner_facts) {
    const owner = (await api(`climat/${entry.climat_id}`)).owners;
    assert.equal(owner.monopole, true);
    assert.equal(owner.owners_count ?? null, null);
  }
  for (const story of report.stories) {
    assert.equal((await api(`climat/${story.climat_id}`)).etymology.text_ko, story.text_ko);
  }
  for (const lang of ['ko', 'en', 'ja']) {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(`${base}/?debug&lang=${lang}&region=burgundy`);
      await page.waitForFunction(() => !!window.__map);
      const search = async (query, title) => {
        await page.locator('.search input').fill(query);
        await page.locator('#search-results').getByText(title, { exact: true }).click();
        await page.locator('.place h2').filter({ hasText: title }).waitFor();
      };
      await search('Domaine Berthenet', 'Domaine Berthenet');
      assert.equal(await page.locator('.place .cuvees li').count(), 8);
      await page.locator('.place .cuvees button').filter({ hasText: 'Saint Morille' }).click();
      await page.locator('.place h2').filter({ hasText: /Morille/ }).waitFor();
      await page.locator('.place .facts button.link').filter({ hasText: /Morille/ }).click();
      const story = report.stories.find(s => s.climat_id === 'montagny-premier-cru-sainte-morille');
      const translated = lang === 'ko' ? story.text_ko : JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url)))[story.text_ko];
      await page.getByText(translated, { exact: true }).waitFor();
      assert.ok(await page.locator('.place .sources a').count() > 0);
      await page.waitForFunction(() => window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 60000 });
      await page.screenshot({ path: `${out}/${lang}-${mobile ? 'mobile' : 'desktop'}.png` });
      await page.getByText(translated, { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${out}/${lang}-${mobile ? 'mobile' : 'desktop'}-story.png` });
      await page.locator('.place-close').click();
      // Cross-region camera travel must not reset language; return and reload.
      await page.evaluate(() => window.__map.jumpTo({ center: [4.03, 49.04], zoom: 9 }));
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      await page.reload();
      await page.waitForFunction(() => !!window.__map);
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      await search('Domaine Berthenet', 'Domaine Berthenet');
      results.push({ lang, mobile, producerWines: 8, story: true, reload: true });
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ results, errors }, null, 2));
} finally { await browser.close(); }

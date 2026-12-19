// Local, read-only navigation checks. No searches leave the drawer.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launch } from './browser.mjs';
import { switchInDrawer } from './region-navigation.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname, "127.0.0.1");
const out = process.argv[3] ?? '.tmp/shots/drawer';
await mkdir(out, { recursive: true });
const browser = await launch();
try {
  for (const width of [390, 1440]) {
    const mobile = width === 390;
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const open = async () => {
      await page.locator(mobile ? '.region-explore' : '.search-menu').click();
      await page.waitForFunction(() => document.querySelector('.drawer.open')?.getBoundingClientRect().left === 0);
    };
    const drawer = page.locator('.drawer.open');
    const search = drawer.locator('.drawer-search input');
    const shot = async name => {
      await page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(), null, { timeout: 90000 });
      await page.screenshot({ path: out + '/' + width + '-' + name + '.png' });
    };
    await page.goto(base + '/?debug&lang=en');
    await page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded(), null, { timeout: 90000 });
    assert.equal(await page.locator('.drawer-guides a').count(), 26);
    await open();
    await search.fill('MUSIGNY');
    await drawer.locator('.drawer-options').getByText('Musigny', { exact: true }).first().waitFor();
    await search.fill('zz-no-match');
    await drawer.getByText('No matches found.').waitFor();
    await drawer.getByRole('button', { name: 'Clear search', exact: true }).click();
    assert.equal(await search.inputValue(), '');
    await drawer.locator('.sidebar').waitFor();
    await shot('burgundy');
    for (const [region, name, query = name] of [
      ['Champagne', 'Avize', '아비즈'], ['Barolo', 'Arborina'], ['Barbaresco', 'Asili'],
      ['Chianti Classico', 'Lamole'], ['Etna', 'Cottanera'], ['Rioja', 'Ábalos', 'ABALOS'],
      ['Ribera del Duero', 'Adrada de Haza'], ['Galicia', 'Val do Salnés', 'salnes'],
      ['Priorat', 'Gratallops'], ['Great Southern', 'Denmark'],
    ]) {
      await switchInDrawer(page, region);
      assert.equal(await search.inputValue(), '');
      if (region === 'Great Southern') await shot('subregions');
      await search.fill(query);
      const row = drawer.locator('.drawer-options button').filter({ hasText: name });
      await row.first().waitFor();
      if (region === 'Champagne') await shot('search');
      await row.first().click();
      await drawer.waitFor({ state: 'detached' });
      await page.locator('.place-head h2').filter({ hasText: name }).waitFor();
      if (region === 'Champagne') {
        await page.waitForFunction(() => !window.__map.isMoving() && window.__map.getZoom() > 11 && window.__map.getBounds().contains([4.004, 48.973]));
        await shot('avize');
      }
      console.log(width, region, name);
      await page.locator('.place-close').click();
      await open();
    }
    await drawer.locator('.drawer-back').click();
    assert.equal(await drawer.locator('.drawer-options button').count(), 26);
    await shot('countries');
    await page.keyboard.press('Escape');
    for (const [lang, label] of [['ko', '이 산지에서 검색'], ['ja', 'この産地内を検索']]) {
      await page.goto(base + '/?debug&lang=' + lang + '&region=champagne');
      await page.waitForFunction(() => !!window.__map);
      await open();
      await drawer.getByRole('searchbox', { name: label }).waitFor();
      await search.fill('AVIZE');
      await drawer.getByRole('button', { name: 'Avize', exact: true }).waitFor();
      assert.ok(await drawer.evaluate(el => el.scrollWidth <= el.clientWidth));
      await shot(lang);
      await page.keyboard.press('Escape');
    }
    await page.reload();
    await page.waitForFunction(() => !!window.__map);
    await open();
    assert.equal(await search.inputValue(), '');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8090';
const browser = await launch();
const hangul = /[가-힣]/u;
async function navigation(page) {
 const trigger=page.locator('.region-explore');
 if(await trigger.isVisible() && !await page.locator('dialog[open]').count()) await trigger.click();
}
async function dismissNavigation(page) {
 if(await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
}
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, locale: 'en-US' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/?debug&lang=en');
    await page.waitForFunction(() => !!window.__map);
    for (const [name, count] of [['Burgundy',121],['Bordeaux',42],['Rhône',54]]) {
      await navigation(page);
      await page.getByRole('radio', { name, exact: true }).click();
      const select = page.locator('.appellation-select');
      assert.equal(await select.locator('optgroup option').count(), count);
      assert(!hangul.test(await select.textContent()), name + ': untranslated options');
      for (const label of await select.locator('optgroup').evaluateAll(ns => ns.map(n => n.label))) assert(!hangul.test(label), label);
    }
    const select = page.locator('.appellation-select');
    const rh = await (await page.request.get(base + '/api/rhone')).json();
    for (const id of ['rh-1367', 'rh-ducheduzes', rh.lieuxdits[0].id]) {
      if (id.startsWith('rh-ld-')) {
        await dismissNavigation(page);
        const search = page.locator('.search input');
        await search.fill(rh.lieuxdits[0].name);
        await page.locator('#search-results [role="option"] button').filter({ hasText: rh.lieuxdits[0].name }).first().click();
      } else { await navigation(page); await select.selectOption(id); }
      await page.locator('.place').waitFor();
      await page.waitForTimeout(350);
      const text = await page.locator('.place').evaluate(el => {
        const copy = el.cloneNode(true);
        copy.querySelectorAll('.place-ko, .r-ko').forEach(n => n.remove());
        return copy.textContent;
      });
      assert(!hangul.test(text), 'Untranslated detail: ' + text);
      await navigation(page);
      await page.getByRole('button', { name: '한국어', exact: true }).click();
      assert.equal(await page.locator('html').getAttribute('lang'), 'ko');
      await page.getByRole('button', { name: 'English', exact: true }).click();
      await dismissNavigation(page);
      await page.locator('.place-close').click();
    }
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await page.screenshot({path: `.tmp/shots/rhone-language-${width}.png`});
    await page.close();
  }
  console.log('English: all three dropdowns, Rhône AOC/missing boundary/lieu-dit details, live language switching and persistence passed');
} finally { await browser.close(); }

// Classification guide only: region boundaries and vineyards are not loaded.
// CHROME=<chrome-headless-shell> node web/scripts/italy.mjs http://127.0.0.1:8090
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
const out = '.tmp/shots/italy';
mkdirSync(out, {recursive: true});
const browser = await launch();
const errors = [];
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}/?debug&lang=ko`);
  await page.waitForFunction(() => !!window.__map);
  assert.equal(await page.getByRole('radio', {name: '바롤로', exact: true}).count(), 1);
  await page.getByRole('button', {name: '도움말', exact: true}).click();
  const guideLink = page.getByRole('menuitem', {name: '사용 가이드', exact: true});
  await guideLink.waitFor();
  assert.equal(await page.getByRole('menuitem', {name: '이탈리아 산지 읽기'}).count(), 0);
  await guideLink.click();
  await page.locator('a[href="#italy"]').click();
  await page.waitForURL('**/guide*#italy');
  const guide = page.locator('.italy-guide');
  await guide.waitFor();
  // Hash navigation must expose the guide, not leave the user at the top of the long page.
  const top = await page.locator('#italy').evaluate(el => el.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 100, `anchor not visible: ${top}`);
  assert.match(await guide.innerText(), /법정 산지·소유 경계와 다릅니다/);

  for (const [width, height] of [[1440, 1000], [390, 844]]) {
    await page.setViewportSize({width, height});
    for (const [lang, language] of [['ko', '한국어'], ['en', 'English']]) {
      await page.getByRole('link', {name: language, exact: true}).click();
      await guide.waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      const select = guide.locator('select');
      const examples = [
        ['Barolo', 'DOCG', 'MGA', 'Riserva'],
        ['Barbaresco', 'DOCG', 'MGA', 'Riserva'],
        ['Chianti Classico', 'DOCG', 'UGA', 'Gran Selezione'],
        ['Etna', 'DOC', 'Contrada', 'Bianco Superiore'],
      ];
      for (const [name, designation, geography, term] of examples) {
        await select.selectOption({label: name});
        const example = guide.locator('.origin-example');
        assert.equal(await example.locator('h3').innerText(), name);
        assert.equal(await example.locator('.origin-facts strong').nth(0).innerText(), designation);
        assert.equal(await example.locator('.origin-facts strong').nth(1).innerText(), geography);
        assert.ok((await example.locator('.origin-facts strong').nth(2).innerText()).includes(term));
        await example.locator('.origin-sources summary').click();
        assert.ok(await example.locator('.origin-sources a').count() > 0);
        assert.ok(await example.locator('.origin-sources a').first().isVisible());
        assert.match(await example.innerText(), /2026-10-22/);
        if (name === 'Etna') assert.match(await example.innerText(), /Milo/);
        if (lang === 'en') assert.doesNotMatch(await guide.innerText(), /[가-힣]/);
        await example.locator('.origin-sources summary').click();
      }
      await guide.locator('.origin-terms summary').click();
      if (lang === 'en') assert.doesNotMatch(await guide.innerText(), /[가-힣]/);
      await guide.locator('.origin-terms summary').click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
      await select.selectOption({label: 'Chianti Classico'});
      await page.locator('#italy').evaluate(el => el.scrollIntoView());
      await page.screenshot({path: `${out}/${width}-${lang}.png`});
      if (width === 390) await guide.locator('.origin-example').screenshot({path: `${out}/example-${lang}.png`});
    }
  }
  await page.reload();
  await guide.waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await guide.locator('select').focus();
  // Native select type-ahead works without automating the OS popup menu.
  await page.keyboard.press('e');
  await page.waitForFunction(() => document.querySelector('.origin-example h3')?.textContent === 'Etna');
  assert.equal(await guide.locator('option:checked').innerText(), 'Etna');
  await guide.locator('.origin-sources summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await guide.locator('.origin-sources').getAttribute('open'), '');
  assert.deepEqual(errors, []);
  console.log('PASS: help menu, guide TOC, anchor, 4 examples × 2 languages × 2 widths, sources, no overflow, language persistence, keyboard');
} finally {
  await browser.close();
}

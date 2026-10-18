// Common AOC dropdown: grouping, detail selection, filters and mobile layout.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8090';
await mkdir('.tmp/shots', { recursive: true });
const browser = await launch();
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/?debug');
    await page.waitForFunction(() => !!window.__map);
    for (const name of ['부르고뉴', '보르도', '론']) {
      await page.getByRole('radio', { name, exact: true }).click();
      const select = page.getByLabel(name + ' AOC 선택');
      await select.waitFor();
      const groups = await select.locator('optgroup').count();
      const options = await select.locator('optgroup option').evaluateAll(nodes => nodes.map(n => ({ id: n.value, label: n.textContent })));
      assert(options.every(o => /[가-힣]/u.test(o.label)), name + ': all labels have Korean readings');
      assert(groups > 1, name + ': grouped entries');
      assert(options.length > 20, name + ': full list');
      assert.equal(new Set(options.map(o => o.id)).size, options.length);
      if (name === '론') assert.equal(options.length, 54);
      if (name === '부르고뉴') {
        const index = await (await page.request.get(base + '/api/climats')).json();
        const entries = new Map(index.entries.map(e => [e.id, e]));
        assert(options.every(o => {
          const e = entries.get(o.id);
          return e && e.drawn && (e.grade === 'regional' || (e.kind === 'app' && ['village', 'grand'].includes(e.grade)));
        }), 'appellations only, no individual premier cru climats');
        await page.getByRole('button', { name: '그랑 크뤼 투어', exact: true }).waitFor();
      }
      if (name === '보르도') assert(await page.locator('.region-chips button[aria-pressed]').count() > 1);
      await select.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `.tmp/shots/appellations-${name}-${width}.png` });
      // Check both ends of the grouped catalog, not just the first entry.
      for (const option of [options[0], options.at(-1)]) {
        await select.selectOption(option.id);
        await page.locator('.place').waitFor();
        await page.locator('.place-close').click();
        await select.waitFor();
        assert.equal(await select.inputValue(), '');
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      console.log(width, name, groups, options.length);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}

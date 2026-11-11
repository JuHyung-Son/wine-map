import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use a local server');
const hangul = /[가-힣]/u;
const cases = [
  ['부르고뉴', 'Bonnes-Mares', 'Bonnes-Mares'],
  ['상파뉴', 'Bollinger', 'Bollinger'],
  ['나파 밸리', 'Oakville', 'Oakville'],
  ['소노마', 'Russian River Valley', 'Russian River Valley'],
  ['오리건 · 윌래밋 밸리', 'Dundee Hills', 'Dundee Hills'],
  ['프리오랏', 'Gratallops', 'Gratallops'],
  ['리베라 델 두에로', 'Vega Sicilia', 'Bodegas Vega Sicilia, S.A.'],
  ['바롤로', 'Vietti', 'Vietti'],
  ['바르바레스코', 'Gaja', 'GAJA'],
  ['키안티 클라시코', 'Fontodi', 'Fontodi'],
  ['에트나', 'Benanti', 'BENANTI'],
];

async function noKorean(locator, context) {
  const attrs = await locator.evaluate(root => [root, ...root.querySelectorAll('[title], [aria-label], [placeholder]')]
    .filter(el => el.checkVisibility({checkVisibilityCSS: true}) && !el.closest('.language-switcher'))
    .flatMap(el => ['title', 'aria-label', 'placeholder'].map(key => el.getAttribute(key)).filter(Boolean)));
  const body = await locator.evaluate(root => {
    if (root.tagName !== 'BODY') return root.innerText;
    return [...root.querySelectorAll('button, select, .legends')]
      .filter(el => el.checkVisibility({checkVisibilityCSS: true}) && !el.closest('.language-switcher'))
      .map(el => el.innerText).join('\n');
  });
  const leaks = [...attrs, ...body.split('\n')].filter(text => hangul.test(text));
  assert.deepEqual([...new Set(leaks)], [], context);
}

async function openSearch(page, query, name, context) {
  await page.locator('input[role=combobox]').fill(query);
  const results = page.locator('#search-results');
  const result = results.locator('button').filter({hasText: name}).first();
  await result.waitFor();
  await noKorean(results, context + ': search');
  await result.click();
  const panel = page.locator('.place');
  await panel.getByRole('heading', {name, exact: true}).first().waitFor();
  return panel;
}

const browser = await launch();
try {
  for (const lang of ['en', 'ja']) {
    const strings = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url)));
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    page.setDefaultTimeout(15000);
    await page.goto(base + '/?debug&lang=' + lang);
    await page.waitForFunction(() => !!window.__map?.getLayer('aoc-fill'));
    for (const [region, query, name] of cases) {
      const context = lang + ': ' + region;
      await page.getByRole('radio', {name: strings[region], exact: true}).click();
      await page.waitForFunction(() => !window.__map.isMoving() &&
        window.__map.queryRenderedFeatures().some(f => f.layer.layout?.['text-field']));
      await noKorean(page.locator('body'), context + ': navigation');
      const mapLeaks = await page.evaluate(() => {
        const keys = x => Array.isArray(x) ? x[0] === 'get' ? [x[1]] : x.flatMap(keys) :
          typeof x === 'string' ? [...x.matchAll(/\{([^}]+)\}/g)].map(m => m[1]) : [];
        return window.__map.queryRenderedFeatures().flatMap(f =>
          keys(f.layer.layout?.['text-field']).map(k => f.properties[k])
            .filter(value => /[가-힣]/u.test(value ?? '')));
      });
      assert.deepEqual([...new Set(mapLeaks)], [], context + ': map labels');
      const panel = await openSearch(page, query, name, context);
      for (const summary of await panel.locator('details > summary').all()) {
        if (await summary.isVisible()) await summary.click();
      }
      await noKorean(panel, context + ': detail');
      await panel.locator('.place-close').click();
    }

    await page.getByRole('radio', {name: strings['부르고뉴'], exact: true}).click();
    await page.getByRole('button', {name: strings['역사'], exact: true}).click();
    const history = page.locator('.history-card');
    await history.locator('.tl-pt').first().waitFor();
    await noKorean(history, lang + ': history tooltip and accessible name');
    await history.locator('.place-close').click();

    for (const name of ['La Coutière', 'La Toppe au Vert']) {
      const panel = await openSearch(page, name, name, lang + ': Burgundy');
      await panel.getByRole('button', {name: strings['비교에 추가'], exact: true}).click();
      await panel.locator('.place-close').click();
    }
    await page.locator('.tray-go').click();
    const comparison = page.locator('.compare');
    await comparison.getByRole('button', {name: 'La Coutière', exact: true}).waitFor();
    await noKorean(comparison, lang + ': comparison');
    await page.close();
    console.log(`PASS: ${lang}, ${cases.length} regions (map, navigation, search, detail), Burgundy history and comparison`);
  }
} finally {
  await browser.close();
}

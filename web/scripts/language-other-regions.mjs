import { switchInDrawer } from './region-navigation.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use a local server');
const hangul = /[가-힣]/u;
const leaks = [];
const report = (context, values) => {
  if (values.length) {
    const message = `${context}: ${[...new Set(values)].join(' | ')}`;
    console.error(message);
    leaks.push(message);
  }
};
// Raster imagery is not under test here. Keep real app vectors, glyphs and API data.
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ZkAAAAASUVORK5CYII=', 'base64');
// Reference views with real labels, independent of overview zoom and viewport.
const cases = [
  ['부르고뉴', 'Bonnes-Mares', 'Bonnes-Mares', [4.95, 47.16], 'village-label'],
  ['보르도', 'Pauillac', 'Pauillac', [-0.78, 45.20], 'bx-label'],
  ['론', 'Hermitage', 'Hermitage', [4.848, 45.077], 'rh-label'],
  ['상파뉴', 'Bollinger', 'Bollinger', [4.05, 49.03], 'cp-commune-label'],
  ['나파 밸리', 'Oakville', 'Oakville', [-122.384, 38.432], 'ava-label'],
  ['소노마', 'Russian River Valley', 'Russian River Valley', [-122.851, 38.476], 'ava-label'],
  ['오리건 · 윌래밋 밸리', 'Dundee Hills', 'Dundee Hills', [-123.06, 45.279], 'ava-label'],
  ['프리오랏', 'Gratallops', 'Gratallops', [0.78, 41.195], 'priorat-label'],
  ['리베라 델 두에로', 'Vega Sicilia', 'Bodegas Vega Sicilia, S.A.', [-4.295, 41.63], 'domaine-label', 12],
  ['바롤로', 'Vietti', 'Vietti', [7.96, 44.61], 'region-origin-label'],
  ['바르바레스코', 'Gaja', 'GAJA', [8.08, 44.70], 'region-origin-label'],
  ['키안티 클라시코', 'Fontodi', 'Fontodi', [11.35, 43.52], 'region-origin-label'],
  ['에트나', 'Benanti', 'BENANTI', [15.04, 37.80], 'region-origin-label'],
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
  report(context, [...attrs, ...body.split('\n')].filter(text => hangul.test(text)));
}

async function openSearch(page, query, name, context) {
  await page.locator('input[role=combobox]').fill(query);
  const results = page.locator('#search-results');
  const result = results.locator('button').filter({hasText: name}).first();
  await result.waitFor();
  if (context) await noKorean(results, context + ': search');
  await result.click();
  const panel = page.locator('.place');
  await panel.getByRole('heading', {name, exact: true}).first().waitFor();
  return panel;
}

const browser = await launch();
try {
  for (const [lang, width] of ['ko', 'en', 'ja'].flatMap(lang => [1440, 390].map(width => [lang, width]))) {
    const mobile = width === 390;
    const strings = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url)));
    const t = key => strings[key] ?? key;
    const page = await browser.newPage({viewport: {width, height: 900}});
    const initialLeakCount = leaks.length;
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/\/ign\/(wmts|maps)\//, route => route.fulfill({contentType: 'image/png', body: pixel}));
    await page.goto(base + '/?debug&lang=' + lang);
    await page.waitForFunction(() => !!window.__map?.getLayer('aoc-fill'));
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.equal(await page.locator('input[role=combobox]').getAttribute('placeholder'), t('밭·생산자·뀌베·라벨 검색'));
    for (const [region, query, name, center, layer, zoom = 11] of cases) {
      const context = `${lang}, ${width}px: ${region}`;
      if (mobile) {
        await page.locator('.region-explore').click();
        await switchInDrawer(page, t(region));
      } else {
        const radio = page.locator('.region-seg').getByRole('radio', {name: t(region), exact: true});
        await radio.click();
        assert.equal(await radio.getAttribute('aria-checked'), 'true', context);
        if (region === cases.at(-1)[0]) assert.equal(await page.locator('.region-seg [role=radio]').count(), cases.length, 'Update language coverage when adding a region');
      }
      if (lang !== 'ko') await noKorean(page.locator('body'), context + ': navigation');
      if (mobile) await page.keyboard.press('Escape');
      // Inspect the reference view without waiting on an animated trip across the atlas.
      await page.evaluate(view => { window.__map.stop().jumpTo(view); }, {center, zoom});
      await page.waitForFunction(layer => window.__map.getLayer(layer) && window.__map.queryRenderedFeatures({layers: [layer]}).length > 0, layer, {polling: 150})
        .catch(cause => { throw new Error(context + ': no rendered labels in ' + layer, {cause}); });
      if (lang !== 'ko') {
        const mapLeaks = await page.evaluate(() => {
          const keys = x => Array.isArray(x) ? x[0] === 'get' ? [x[1]] : x.flatMap(keys) :
            typeof x === 'string' ? [...x.matchAll(/\{([^}]+)\}/g)].map(m => m[1]) : [];
          const map = window.__map;
          const layers = map.getStyle().layers.filter(l => l.layout?.['text-field']).map(l => l.id);
          return map.queryRenderedFeatures({layers}).flatMap(f =>
            keys(f.layer.layout?.['text-field']).map(k => f.properties[k])
              .filter(value => /[가-힣]/u.test(value ?? '')));
        });
        report(context + ': map labels', mapLeaks);
      }
      const panel = await openSearch(page, query, name, lang === 'ko' ? null : context);
      for (const summary of await panel.locator('details > summary').all()) {
        if (await summary.isVisible()) await summary.click();
      }
      if (lang !== 'ko') await noKorean(panel, context + ': detail');
      await panel.locator('.place-close').click();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal overflow');

    if (!mobile && lang !== 'ko') {
      await page.getByRole('radio', {name: t('부르고뉴'), exact: true}).click();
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
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`${leaks.length === initialLeakCount ? 'PASS' : 'FAIL'}: ${lang}, ${width}px, ${cases.length} regions (map, navigation, search, detail)`);
  }
  assert.deepEqual(leaks, [], 'Untranslated visible copy');
} finally {
  await browser.close();
}

import { selectRegion, switchInDrawer } from './region-navigation.mjs';
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use a local server');
const browser = await launch();
const hangul = /[가-힣]/u;
const frenchLabel = ['upcase', ['get', 'n']];
const cases = [
  { region: ['Bordeaux', 'ボルドー'], name: 'Pauillac', id: 'bx-pauillac', layer: 'bx-label', center: [-0.78, 45.20], japanese: 'ポイヤック' },
  { region: ['Rhône', 'ローヌ'], name: 'Hermitage', id: 'rh-1367', layer: 'rh-label', center: [4.848, 45.077] },
];

async function noKorean(locator) {
  assert.doesNotMatch(await locator.innerText(), hangul);
  const attrs = await locator.locator('[title], [aria-label]').evaluateAll(els =>
    els.flatMap(el => [el.getAttribute('title'), el.getAttribute('aria-label')]).filter(Boolean));
  for (const value of attrs) assert.doesNotMatch(value, hangul);
}
const layout = (page, layer) => page.evaluate(id => window.__map.getLayoutProperty(id, 'text-field'), layer);
const camera = page => page.evaluate(() => {
  const map = window.__map;
  return [map.getCenter().toArray(), map.getZoom(), map.getPitch(), map.getBearing()];
});

try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const dialog = page.locator('.drawer.open');
    const navigation = async () => {
      const trigger = page.locator('.region-explore');
      if (await trigger.isVisible() && !await dialog.count()) await trigger.click();
    };
    const dismiss = async () => {
      if (await dialog.count()) await page.keyboard.press('Escape');
    };
    const setLanguage = async name => {
      await navigation();
      await page.getByRole('button', { name, exact: true }).click();
      await dismiss();
    };

    for (const [index, lang] of ['en', 'ja'].entries()) {
      await page.goto(base + '/?debug&lang=' + lang);
      await page.waitForFunction(() => !!window.__map?.getLayer('bx-label'));
      const atlas = lang === 'en';
      const source = atlas ? 'atlas-dem' : 'world-imagery';
      const previousSource = atlas ? 'world-imagery' : 'atlas-dem';
      assert.ok(await page.evaluate(id => !!window.__map.getSource(id), previousSource));
      await page.getByRole('button', { name: atlas ? 'Layers' : 'レイヤー', exact: true }).click();
      const background = page.locator('#layer-card').getByRole('radio', { name: atlas ? 'Atlas' : '衛星写真', exact: true });
      await background.click();
      assert.equal(await background.getAttribute('aria-checked'), 'true');
      await page.keyboard.press('Escape');
      await page.waitForFunction(id => !!window.__map.getSource(id), source);
      for (const { layer } of cases) assert.deepEqual(await layout(page, layer), frenchLabel, layer + ': background switch changed label language');

      for (const { region, name, id, layer, center, japanese } of cases) {
        await navigation();
        if (width === 390) {
          await switchInDrawer(page, region[index]);
          await dialog.locator('.drawer-search input').fill(name);
          await dialog.locator('.drawer-options').getByRole('button', { name, exact: true }).waitFor();
          await noKorean(dialog.locator('.drawer-regions'));
          await dismiss();
        } else {
          await selectRegion(page, region[index], false);
          const select = page.locator('.appellation-select');
          if (layer === 'bx-label') assert.equal(await select.getAttribute('aria-label'),
            lang === 'en' ? 'Select a Bordeaux AOC' : 'ボルドーのAOCを選択');
          assert.equal(await select.locator('option[value="' + id + '"]').textContent(), name);
          await noKorean(select);
        }

        await page.evaluate(center => { window.__map.jumpTo({ center, zoom: 11 }); }, center);
        await page.waitForFunction(({ layer, name }) => window.__map.queryRenderedFeatures({ layers: [layer] }).some(f => f.properties.n === name), { layer, name });
        assert.deepEqual(await layout(page, layer), frenchLabel);

        const search = page.locator('input[role=combobox]');
        await search.fill(name);
        const results = page.locator('#search-results');
        const result = results.getByRole('option').filter({ has: page.locator('.r-name').filter({ hasText: name }) }).first();
        await result.waitFor();
        await noKorean(results);
        if (lang === 'en') assert.equal(await result.locator('.r-alias').count(), 0);
        if (lang === 'ja' && japanese) await result.getByText(japanese, { exact: true }).waitFor();
        await result.locator('button').click();

        const panel = page.locator('.place');
        await panel.getByRole('heading', { name, exact: true }).waitFor();
        await noKorean(panel);
        if (lang === 'en') assert.equal(await panel.locator('.place-alias').count(), 0);
        if (lang === 'ja' && japanese) await panel.getByText(japanese, { exact: true }).waitFor();
        await page.waitForFunction(() => !window.__map.isMoving());
        const before = await camera(page);
        await setLanguage('한국어');
        assert.equal(await page.locator('html').getAttribute('lang'), 'ko');
        assert.match(JSON.stringify(await layout(page, layer)), /"ko"/);
        assert.match(await panel.locator('.place-alias').innerText(), hangul);
        await setLanguage(lang === 'en' ? 'English' : '日本語');
        assert.equal(await page.locator('html').getAttribute('lang'), lang);
        assert.deepEqual(await layout(page, layer), frenchLabel);
        assert.deepEqual(await camera(page), before, 'language switch moved the map');
        await panel.getByRole('heading', { name, exact: true }).waitFor();
        await noKorean(panel);
        await panel.locator('.place-close').click();
      }
      if (width === 1440) {
        for (const [query, name] of [['Château Talbot', 'Château Talbot'], ['Châteauneuf-du-Pape', 'Châteauneuf-du-Pape Blanc']]) {
          await page.locator('input[role=combobox]').fill(query);
          const results = page.locator('#search-results');
          const result = results.getByRole('option').filter({ has: page.locator('.r-name').filter({ hasText: name }) }).first();
          await result.waitFor();
          await noKorean(results);
          await result.locator('button').click();
          const panel = page.locator('.place');
          await panel.getByRole('heading', { name, exact: true }).waitFor();
          await noKorean(panel);
          await panel.locator('.place-close').click();
        }
      }
      // Reload without the explicit URL override so the saved language is exercised.
      await page.evaluate(() => {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      });
      await page.reload();
      await page.waitForFunction(() => !!window.__map?.getLayer('rh-label'));
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      assert.ok(await page.evaluate(id => !!window.__map.getSource(id), source), 'background preference did not survive region/language changes and reload');
      assert.deepEqual(await layout(page, 'rh-label'), frenchLabel);
      assert.deepEqual(await layout(page, 'bx-label'), frenchLabel);
      console.log(`PASS: ${lang}, ${width}px — both regions, ${atlas ? 'map' : 'satellite'} background`);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS: Bordeaux and Rhône rendered labels, search and details in English/Japanese, live Korean switch, reload, desktop/mobile');
} finally {
  await browser.close();
}

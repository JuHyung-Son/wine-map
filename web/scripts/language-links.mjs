import assert from 'node:assert/strict';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use a local server');
const browser = await launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [lang, saved] of [['fr', 'it'], ['it', 'es'], ['es', 'en'], ['en', 'ja'], ['ja', 'ko'], ['ko', 'fr']]) {
    await page.goto(base + '/?lang=' + saved);
    await page.locator('.language-switcher button[lang="' + saved + '"]').click();
    await page.goto(base + '/');
    await page.locator('.language-switcher button[aria-pressed="true"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), saved);

    for (const path of ['regions/burgundy', 'producers/chateau-talbot']) {
      const response = await page.goto(`${base}/${lang}/${path}?lang=${saved}`);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator('html').getAttribute('lang'), lang, 'localized path must win over query and preference');
      const intro = await page.locator('main .lead').innerText();
      if (lang === 'ko') assert.match(intro, /[가-힣]/u);
      else assert.doesNotMatch(intro, /[가-힣]/u);
      if (lang === 'ja') assert.match(intro, /[ぁ-ヿ]/u);
      for (const alternate of ['fr', 'it', 'es', 'en', 'ja', 'ko']) {
        assert.equal(await page.locator(`.page-top a[hreflang="${alternate}"]`).getAttribute('href'), `/${alternate}/${path}`);
      }
    }

    await page.locator('.region-map-link').click();
    await page.locator('.place').getByRole('heading', { name: 'Château Talbot', exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.equal(new URL(page.url()).searchParams.get('lang'), lang);

    // Ordinary explicit links set a preference; an immutable shared scene must not.
    const scene = new URL(page.url());
    await page.goto(base + '/?lang=' + saved);
    await page.locator('.language-switcher button[lang="' + saved + '"][aria-pressed="true"]').waitFor();
    scene.searchParams.set('debug', '');
    scene.searchParams.set('view', '-0.75,45.15,11,0,0');
    scene.searchParams.set('scene', JSON.stringify({
      v: 1, region: 'bordeaux', basemap: 'satellite', analysis: 'none',
      layers: { grades: true, lieuxdits: true, soil: false, soilOpacity: 0.4, hydro: false, domaines: true },
    }));
    await page.goto(scene.href);
    await page.locator('.place').getByRole('heading', { name: 'Château Talbot', exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    assert.equal(await page.getByRole('alert').count(), 0, 'the shared scene must be valid');
    await page.goto(base + '/');
    await page.locator('.language-switcher button[lang="' + saved + '"][aria-pressed="true"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), saved, 'shared map link must not change the visitor preference');
  }
  assert.deepEqual(errors, []);
  console.log('PASS: guide paths in all six languages, producer map links and preference isolation');
} finally {
  await browser.close();
}

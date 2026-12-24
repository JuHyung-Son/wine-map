// Local only: the six language choices, in order, unclipped and clear of the other controls at each width.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Use a local server');
const NAMES = ['Français', 'Italiano', 'Español', 'English', '日本語', '한국어'];
const LANGS = ['fr', 'it', 'es', 'en', 'ja', 'ko'];
const out = '.tmp/shots/language-switcher';
mkdirSync(out, { recursive: true });
const browser = await launch();
const failures = [];

/** Names in order, every label inside its button, every button inside the box, the box inside the viewport and clear of `others`. */
const inspect = (page, box, others = []) => page.locator(box).evaluate((el, selectors) => {
  const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  const area = el.getBoundingClientRect(), problems = [];
  const items = [...el.querySelectorAll('button, a')];
  for (const item of items) {
    if (item.scrollWidth > item.clientWidth + 1 && getComputedStyle(item).display !== 'inline') problems.push(`${item.innerText} is clipped`);
    if (!inside(item.getBoundingClientRect(), area)) problems.push(`${item.innerText} leaves the switcher`);
  }
  if (area.left < 0 || area.right > innerWidth) problems.push('leaves the viewport');
  if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('page scrolls sideways');
  for (const other of document.querySelectorAll(selectors.join(',') || 'none')) {
    const b = other.getBoundingClientRect();
    if (!el.contains(other) && other.checkVisibility() && b.width && area.left < b.right && area.right > b.left && area.top < b.bottom && area.bottom > b.top) problems.push(`covers ${other.className || other.tagName}`);
  }
  return { names: items.map(item => item.innerText.trim()), problems, size: `${Math.round(area.width)}x${Math.round(area.height)}` };
}, others);
const check = (label, { names, problems, size }) => {
  console.log(label, size, problems.join('; ') || 'ok');
  if (names.join() !== NAMES.join()) problems.push(`order ${names}`);
  failures.push(...problems.map(p => `${label}: ${p}`));
};

/** Business link, language and help: one 36px row in the corner, clear of the search box and chips. */
async function row(page, label) {
  const problems = await page.evaluate(() => {
    const parts = ['.business-pill', '.language-toggle', '.help-btn'].map(s => document.querySelector(s).getBoundingClientRect());
    const found = parts.flatMap((r, i) => [
      Math.round(r.top) === 12 && Math.round(r.height) === 36 ? '' : `part ${i} at ${r.top}, ${r.height}px tall`,
      i && r.left - parts[i - 1].right < 4 ? `part ${i} touches its neighbour` : '',
    ]).filter(Boolean);
    if (Math.round(innerWidth - parts[2].right) !== 12) found.push('not in the corner');
    const a = document.querySelector('.top-right').getBoundingClientRect();
    for (const el of document.querySelectorAll('.search, .story-entry, .region-chips')) {
      const b = el.getBoundingClientRect();
      if (b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) found.push(`covers ${el.className}`);
    }
    return found;
  });
  console.log(label, problems.join('; ') || 'ok');
  failures.push(...problems.map(p => `${label}: ${p}`));
}

async function keyboard(page, width) {
  const toggle = page.locator('.language-toggle'), focused = () => page.evaluate(() => document.activeElement.lang);
  await toggle.focus();
  await page.keyboard.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await focused(), 'fr', 'focus starts on the current language');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(), 'ko');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focused(), 'it');
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'language-toggle', `${width}: Escape returns focus`);
}

async function run([width, height]) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => failures.push(`${width}: ${error.message}`));
  const mobile = width <= 720;
  await page.goto(base + '/?lang=fr&debug', { timeout: 30000 });
  await page.waitForFunction(() => !!window.__map, null, { timeout: 30000 });
  if (mobile) await page.locator('.region-explore').click();
  const box = mobile ? '.drawer.open .language-switcher' : '.language-list';
  if (!mobile) await keyboard(page, width);
  for (const [i, lang] of LANGS.entries()) {
    if (!mobile) await page.locator('.language-toggle').click();
    await page.locator(`${box} [lang="${lang}"]`).click();
    await page.waitForFunction(value => document.documentElement.lang === value, lang);
    if (!mobile) {
      assert.equal(await page.locator('.language-toggle').innerText(), NAMES[i]);
      assert.equal(await page.locator(box).count(), 0, 'choosing closes the menu');
      await row(page, `${width} row ${lang}`);
      await page.screenshot({ path: `${out}/${width}-row-${lang}.png` });
      await page.locator('.language-toggle').click();
    }
    assert.equal(await page.locator(`${box} [${mobile ? 'aria-pressed' : 'aria-checked'}="true"]`).innerText(), NAMES[i]);
    check(`${width} map ${lang}`, await inspect(page, box, mobile ? [] : ['.search', '.language-toggle', '.help', '.maplibregl-ctrl', '.business-pill']));
    await page.screenshot({ path: `${out}/${width}-map-${lang}.png` });
    if (!mobile) {
      await page.mouse.click(width / 2, height / 2);
      assert.equal(await page.locator(box).count(), 0, 'an outside click closes the menu');
    }
  }
  for (const path of ['/fr/guide', '/it/regions/burgundy', '/es/about']) {
    await page.goto(base + path);
    await page.locator('h1').first().waitFor();
    check(`${width} ${path}`, await inspect(page, '.page-top nav:has(a[hreflang])'));
    await page.screenshot({ path: `${out}/${width}${path.replaceAll('/', '-')}.png` });
  }
  await context.close();
}
try {
  await Promise.all([[1440, 900], [1241, 800], [1240, 800], [1024, 768], [900, 1100], [768, 1024], [721, 900], [390, 844], [320, 640]].map(run));
  assert.deepEqual(failures, []);
  console.log('PASS: six languages in order, unclipped, desktop and mobile');
} finally { await browser.close(); }

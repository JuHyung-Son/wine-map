// Measure actual camera positions rather than the easing callback passed to MapLibre.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';

const browser = await launch();
try {
  const page = await browser.newPage({viewport: {width: 1400, height: 940}});
  await page.goto((process.argv[2] ?? 'http://127.0.0.1:8090') + '/?debug&lang=ko');
  await page.waitForFunction(() => window.__map?.loaded());
  await page.locator('.film-ctrl button').click();
  const ready = () => page.waitForSelector('.filming-ui[data-status=ready]');
  const set = async (name, value) => {
    const input = page.getByRole('spinbutton', {name, exact: true});
    await input.fill(value);
    await input.press('Tab');
    assert.equal(await input.inputValue(), value);
  };
  await ready();
  const hold = '장면 유지 시간';
  await set(hold, '0.3');
  const origin = await page.evaluate(() => window.__map.getCenter().lng);
  for (let i = 1; i <= 2; i++) {
    await page.evaluate(lng => {
      const map = window.__map;
      map.jumpTo({center: [lng, map.getCenter().lat]});
    }, origin + i * 0.05);
    await page.locator('.film-strip-actions button').first().click();
    await ready();
    await set(hold, '0.3');
    await set('장면 전환 시간', '2');
  }
  await page.evaluate(origin => {
    window.samples = [];
    for (const event of ['movestart', 'move', 'moveend']) {
      window.__map.on(event, () => window.samples.push({
        event, time: performance.now(), position: (window.__map.getCenter().lng - origin) / 0.05,
      }));
    }
  }, origin);

  for (const chain of [false, true]) {
    if (chain) {
      await page.locator('.film-scene-pick').nth(1).click();
      await ready();
      await set(hold, '0');
    }
    await page.locator('.film-scene-pick').first().click();
    await ready();
    await page.evaluate(() => { window.samples = []; });
    await page.locator('.film-play').click();
    await page.waitForSelector('.filming-ui[data-status=ended]');
    const samples = await page.evaluate(() => window.samples);
    const starts = samples.filter(s => s.event === 'movestart');
    const ends = samples.filter(s => s.event === 'moveend');
    assert.equal(starts.length, 2);
    assert.equal(ends.length, 2);
    const gap = starts[1].time - ends[0].time;
    assert.ok(chain ? gap < 100 : gap >= 280, 'waypoint gap (ms): ' + gap);
    for (const [i, start] of starts.entries()) {
      const progress = [200, 1000, 1800].map(ms => {
        const delta = s => Math.abs(s.time - start.time - ms);
        return samples.reduce((a, b) => delta(a) < delta(b) ? a : b).position - i;
      });
      console.log({chain, i, gap, progress});
      const midpoint = chain ? [0.375, 0.625][i] : 0.5;
      assert.ok(Math.abs(progress[1] - midpoint) < 0.05);
      if (!chain || i === 0) assert.ok(progress[0] < 0.06);
      if (!chain || i === 1) assert.ok(progress[2] > 0.94);
    }
  }
} finally {
  await browser.close();
}

// Check web_vitals and map_perf on the production build through a local-only proxy. No GA hits are sent.
// CHROME=... node web/scripts/perf-analytics.mjs [http://127.0.0.1:8090]
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
const local = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(local).hostname, '127.0.0.1');
const browser = await launch();
const errors = [];

async function open(path, basemap) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  if (basemap) await context.addInitScript(value => localStorage.setItem('winegis.basemap', value), basemap);
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'winegis.com') {
      const response = await context.request.fetch(local + u.pathname + u.search, { method: route.request().method() });
      return route.fulfill({ response });
    }
    if (/google|openai/.test(u.hostname)) return route.fulfill({ status: 200, body: '' });
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`https://winegis.com${path}`);
  const events = name => page.evaluate(n => (window.dataLayer ?? []).map(x => Array.from(x)).filter(x => x[0] === 'event' && x[1] === n).map(x => x[2]), name);
  const waitForMap = () => page.waitForFunction(() => window.dataLayer?.some(x => x[1] === 'map_perf'), null, { timeout: 90000 });
  const hide = () => page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  return { context, page, events, waitForMap, hide };
}

try {
  const map = await open('/?lang=en&region=barolo&debug');
  await map.waitForMap();
  const [perf] = await map.events('map_perf');
  assert.equal(perf.region_id, 'barolo');
  assert.equal(perf.page_lang, 'en');
  assert.equal(perf.non_interaction, true);
  assert.ok(Number.isInteger(perf.map_first_load_ms) && perf.map_first_load_ms > 0);
  assert.ok(Number.isInteger(perf.map_first_idle_ms) && perf.map_first_idle_ms >= perf.map_first_load_ms);
  await map.page.mouse.click(700, 450);
  await map.page.evaluate(() => new Promise(resolve => { window.__map.once('idle', resolve); window.__map.panBy([300, 0]); }));
  assert.equal((await map.events('map_perf')).length, 1, 'pan must not send map_perf again');
  await map.hide(); await map.hide();
  await map.page.waitForTimeout(1500);
  const vitals = await map.events('web_vitals');
  assert.deepEqual(vitals.map(v => v.metric_name).sort(), ['CLS', 'FCP', 'INP', 'LCP', 'TTFB']);
  assert.ok(vitals.every(v => Number.isInteger(v.metric_value_ms) && v.page_type === 'map' && v.non_interaction === true));
  console.log('map', JSON.stringify(perf), JSON.stringify(vitals.map(v => [v.metric_name, v.metric_value_ms, v.metric_rating])));
  await map.context.close();

  const plan = await open('/?lang=en', 'plan');
  await plan.waitForMap();
  const [planPerf] = await plan.events('map_perf');
  assert.ok(!('map_first_load_ms' in planPerf), 'the empty plan style is not a loaded map');
  assert.ok(planPerf.map_first_idle_ms > 0);
  console.log('plan', JSON.stringify(planPerf));
  await plan.context.close();

  const info = await open('/contact?lang=en');
  await info.page.waitForFunction(() => window.dataLayer?.some(x => x[1] === 'web_vitals'));
  await info.hide();
  await info.page.waitForTimeout(1500);
  const infoVitals = await info.events('web_vitals');
  assert.ok(infoVitals.length > 0 && infoVitals.every(v => v.page_type === 'info'));
  assert.equal((await info.events('map_perf')).length, 0);
  await info.context.close();
  assert.deepEqual(errors, []);
  console.log('ok');
} finally { await browser.close(); }

import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { library } from './scenes.mjs';

export function hardware(renderer) {
  return !!renderer?.trim() && !/swiftshader|llvmpipe|softpipe|software/i.test(renderer);
}

export function analytics(url) {
  return /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)$/i.test(url.hostname);
}

async function probe(file) {
  const { stdout } = await promisify(execFile)('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height,codec_name,avg_frame_rate:format=duration', '-of', 'json', file,
  ], { timeout: 30000 });
  const { streams: [video], format } = JSON.parse(stdout);
  const { width, height, codec_name: codec } = video;
  const [n, d] = video.avg_frame_rate.split('/').map(Number);
  const fps = n / d, duration = Number(format.duration);
  if (!width || !height || codec !== 'h264' || !Number.isFinite(fps) || fps <= 0 || !(duration > 0)) {
    throw new Error('Invalid H.264 recording');
  }
  return { width, height, codec, fps, duration };
}

async function film(page, target, input, file) {
  const url = new URL(target);
  url.searchParams.set('debug', '');
  url.searchParams.set('lang', 'en');
  await page.route(analytics, route => route.abort());
  await page.addInitScript(({ origin, data }) => {
    if (location.origin === origin) localStorage.setItem('winegis.scenes.v1', data);
  }, { origin: url.origin, data: JSON.stringify(library(input)) });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__map?.loaded() && window.__map.areTilesLoaded(), null, { timeout: 90000 });
  await page.locator('.search-bar > button').first().click();
  await page.locator('.library-tabs button').nth(1).click();
  await page.locator('.folder-open').filter({ hasText: 'Recorder' }).click();
  await page.locator('.folder-film').click();
  await page.locator('.filming-ui[data-status=ready]').waitFor({ timeout: 60000 });
  if (await page.locator('.film-scene-pick').count() !== input.scenes.length) {
    throw new Error('WineGIS did not load all scenes');
  }
  // Folder settings select the ratio even when the scene changes the UI language.
  const selected = page.locator('.film-ratios [aria-pressed=true]');
  if (input.aspect_ratio.includes(':') && await selected.innerText() !== input.aspect_ratio) {
    throw new Error('Unexpected filming ratio');
  }
  await selected.click();
  await page.locator('.film-check input').last().setChecked(input.show_credits);
  const timeout = 90000 + input.scenes.reduce((ms, s) => ms + (s.duration + s.move + 30) * 1000, 0);
  const [download] = await Promise.all([
    Promise.race([
      page.waitForEvent('download', { timeout }),
      page.locator('.film-message, .filming-ui[data-status=paused]').first().waitFor({ timeout })
        .then(() => { throw new Error('WineGIS recording interrupted or failed'); }),
    ]),
    page.locator('.film-export').click(),
  ]);
  await download.saveAs(file);
  return probe(file);
}

export function createDriver(target = process.env.WINEGIS_BASE_URL || 'https://winegis.com') {
  let cached, checking;
  async function run(input, file, signal) {
    // Empty userDataDir gives each run its own temporary Chrome profile.
    const context = await chromium.launchPersistentContext('', {
      channel: 'chrome', headless: false, serviceWorkers: 'block', acceptDownloads: true,
      viewport: { width: 1160, height: 1100 }, deviceScaleFactor: 1,
      handleSIGINT: false, handleSIGTERM: false,
      args: ['--use-angle=metal', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'],
    });
    const close = () => context.close().catch(() => {});
    signal?.addEventListener('abort', close, { once: true });
    try {
      signal?.throwIfAborted();
      const page = context.pages()[0];
      const gpu_renderer = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const info = gl?.getExtension('WEBGL_debug_renderer_info');
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
      });
      cached = { ok: hardware(gpu_renderer), gpu_renderer, target_url: target };
      if (!input) return cached;
      if (!cached.ok) throw new Error('Hardware WebGL required: ' + (gpu_renderer || 'renderer unavailable'));
      return await film(page, target, input, file);
    } finally {
      signal?.removeEventListener('abort', close);
      await context.close();
    }
  }
  return {
    record: run,
    health(signal) {
      if (cached) return cached;
      checking ??= run(null, null, signal)
        .catch(() => ({ ok: false, gpu_renderer: '', target_url: target }))
        .finally(() => { checking = null; });
      return checking;
    },
  };
}

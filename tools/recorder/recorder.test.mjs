import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, existsSync, writeFileSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { clip, library } from './scenes.mjs';
import { analytics, hardware } from './drive.mjs';
import { recorderServer } from './server.mjs';

const camera = { center: [4.955, 47.18], zoom: 13.4 };
const scenes = [{ camera }, { camera, duration: 2, move: 1, terrain: false, layers: { soil: true } }];
const probe = { width: 1080, height: 1920, fps: 29, duration: 8, codec: 'h264' };

test('scene library preserves shot order, map options and incoming timing', () => {
  const input = clip.parse({ scenes });
  assert.equal(input.show_credits, false);
  const { v, folders: [folder], lastFolder, saved } = library(input);
  assert.equal(v, 2);
  assert.equal(lastFolder, folder.id);
  assert.equal(folder.film.ratio, '9:16');
  assert.equal(saved.length, 2);
  assert.notEqual(saved[0].id, saved[1].id);
  assert.ok(saved.every(s => s.folderId === folder.id));
  assert.deepEqual(folder.film.shots[saved[1].id], {
    duration: 2, move: 1, rotate: false, direction: 1, speed: 6, unlimited: false,
  });
  const [a, b] = saved.map(s => new URLSearchParams(s.query));
  assert.equal(a.get('view'), '4.955,47.18,13.4,0,0');
  assert.equal(a.get('lang'), 'en');
  assert.equal(a.get('terrain'), '1');
  assert.ok(!b.has('terrain'));
  assert.deepEqual(JSON.parse(b.get('scene')), {
    v: 1, region: 'burgundy', basemap: 'satellite', analysis: 'none',
    layers: { grades: true, vineyards: true, lieuxdits: true, soil: true, soilOpacity: 0.6,
      hydro: false, terroir: false, domaines: true, crus: true },
  });
});

test('reject invalid cameras, settings and empty timelines', () => {
  for (const item of [{}, { camera: { ...camera, zoom: 19 } }, { camera, duration: 0 },
    { camera, move: -1 }, { camera, region: 'unknown' }, { camera, layers: { soilOpacity: 2 } }]) {
    assert.equal(clip.safeParse({ scenes: [item] }).success, false);
  }
});

test('weather and sunlight reach the scene only when asked for', () => {
  const read = item => new URLSearchParams(library(clip.parse({ scenes: [{ camera, ...item }] })).saved[0].query);
  const scene = item => JSON.parse(read(item).get('scene'));
  assert.ok(!('weather' in scene({})) && !('sunlight' in scene({})));
  const past = scene({ sunlight: { date: '2023-11-04', minutes: 600 }, weather: { clouds: false } });
  assert.deepEqual(past.sunlight, { date: '2023-11-04', minutes: 600, play: false });
  assert.deepEqual(past.weather, { wind: true, rain: true, clouds: false });
  assert.deepEqual(scene({ weather: {} }).weather, { wind: true, rain: true, clouds: true });
  assert.equal(scene({ sunlight: { date: '0621', minutes: 360, play: true } }).sunlight.play, true);
  for (const item of [{ sunlight: { date: '2023-02-30', minutes: 600 } }, { sunlight: { date: '1980-12-31', minutes: 600 } },
    { sunlight: { date: '0621', minutes: 1440 } }, { sunlight: { date: '0621', minutes: 600 }, weather: {} }, { weather: { fog: true } }]) {
    assert.equal(clip.safeParse({ scenes: [{ camera, ...item }] }).success, false, JSON.stringify(item));
  }
});

test('GPU gate and analytics domain boundaries', () => {
  assert.ok(hardware('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max)'));
  for (const name of ['', null, 'ANGLE (Google, SwiftShader Device)', 'LLVMpipe']) assert.ok(!hardware(name));
  for (const host of ['www.googletagmanager.com', 'google-analytics.com', 'region1.analytics.google.com']) {
    assert.ok(analytics(new URL('https://' + host + '/collect')));
  }
  assert.ok(!analytics(new URL('https://winegis.com/?google-analytics.com')));
});

async function fixture(t, record) {
  const dir = mkdtempSync(join(tmpdir(), 'recorder-'));
  const secret = randomUUID();
  const health = { ok: true, gpu_renderer: 'Apple', target_url: 'https://winegis.com' };
  let time = Date.now();
  const service = recorderServer({ dir, secret, now: () => time, driver: { record, health: () => health } });
  t.after(async () => {
    await service.shutdown();
    rmSync(dir, { recursive: true, force: true });
  });
  service.server.listen(0, '127.0.0.1');
  await once(service.server, 'listening');
  const url = 'http://127.0.0.1:' + service.server.address().port;
  const api = (path, data) => fetch(url + '/v1/clips' + path, {
    headers: { authorization: 'Bearer ' + secret },
    method: data ? 'POST' : 'GET', body: JSON.stringify(data),
  });
  return { api, dir, secret, url, health, shutdown: service.shutdown, advance(ms) { time += ms; service.cleanup(); } };
}

test('HTTP auth, validation, exclusive job, streaming and expiry including orphans', async t => {
  const gate = Promise.withResolvers();
  const { api, dir, url, health, advance } = await fixture(t, async (input, path) => {
    await gate.promise;
    writeFileSync(path, 'video');
    return probe;
  });
  assert.deepEqual(await (await fetch(url + '/health')).json(), health);
  for (const path of ['', '/id', '/id/file']) {
    assert.equal((await fetch(url + '/v1/clips' + path)).status, 401);
  }
  for (const data of [{ scenes: [] }, { scenes, aspect_ratio: '5:2' }, { scenes, show_credits: 1 }]) {
    assert.equal((await api('', data)).status, 400);
  }
  const queued = await api('', { scenes });
  assert.equal(queued.status, 202);
  const { id, status } = await queued.json();
  assert.equal(status, 'queued');
  const path = '/' + id;
  assert.equal((await (await api(path)).json()).status, 'recording');
  assert.equal((await api('', { scenes })).status, 429);
  assert.equal((await api(path + '/file')).status, 409);
  gate.resolve();
  assert.deepEqual(await (await api(path)).json(), { id, status: 'completed', probe });
  const response = await api(path + '/file');
  assert.equal(response.headers.get('content-type'), 'video/mp4');
  assert.equal(await response.text(), 'video');
  const orphan = join(dir, randomUUID() + '.mp4');
  writeFileSync(orphan, '');
  utimesSync(orphan, 1, 1);
  advance(86400000 - 1);
  assert.ok(!existsSync(orphan));
  assert.ok(existsSync(join(dir, id + '.mp4')));
  advance(1);
  assert.ok(!existsSync(join(dir, id + '.mp4')));
  assert.equal((await api(path)).status, 404);
});

test('failure discards partial file and releases slot', async t => {
  const { api, dir } = await fixture(t, async (_, path) => {
    writeFileSync(path, 'partial');
    throw new Error('Hardware WebGL required');
  });
  const { id } = await (await api('', { scenes })).json();
  assert.deepEqual(await (await api('/' + id)).json(), { id, status: 'failed', error: 'Hardware WebGL required' });
  assert.ok(!existsSync(join(dir, id + '.mp4')));
  assert.equal((await api('', { scenes })).status, 202);
});

test('stdio JSON-RPC lists and calls all tools against local mock recorder', async t => {
  const inputs = [];
  const { dir, secret, url } = await fixture(t, async (input, path) => {
    inputs.push(input);
    writeFileSync(path, 'mock mp4');
    return probe;
  });
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [join(import.meta.dirname, 'mcp.mjs')],
    env: { WINEGIS_RECORDER_TOKEN: secret, WINEGIS_RECORDER_URL: url },
  }));
  t.after(() => client.close());
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['fetch_winegis_clip', 'get_winegis_clip', 'record_winegis_clip']);
  async function call(name, args) {
    const reply = await client.callTool({ name, arguments: args });
    assert.ok(!reply.isError, reply.content[0].text);
    return JSON.parse(reply.content[0].text);
  }
  const { id, status } = await call('record_winegis_clip', { scenes, wait: false });
  assert.equal(status, 'queued');
  assert.deepEqual(inputs[0], clip.parse({ scenes }));
  assert.deepEqual(await call('get_winegis_clip', { id }), { id, status: 'completed', probe });
  const dest_path = join(dir, 'copy.mp4');
  await call('fetch_winegis_clip', { id, dest_path });
  assert.equal(readFileSync(dest_path, 'utf8'), 'mock mp4');
  assert.equal((await client.callTool({ name: 'fetch_winegis_clip', arguments: { id, dest_path } })).isError, true);
  const done = await call('record_winegis_clip', { scenes, aspect_ratio: '1:1', show_credits: true });
  assert.equal(done.status, 'completed');
  assert.equal(inputs[1].aspect_ratio, '1:1');
  assert.equal(inputs[1].show_credits, true);
});

test('shutdown cancels the active recording and waits for cleanup', async t => {
  let stopped = false;
  const { api, dir, shutdown } = await fixture(t, async (_, path, signal) => {
    writeFileSync(path, 'partial');
    await once(signal, 'abort');
    stopped = true;
    signal.throwIfAborted();
  });
  const { id } = await (await api('', { scenes })).json();
  await shutdown();
  assert.ok(stopped);
  assert.ok(!existsSync(join(dir, id + '.mp4')));
});

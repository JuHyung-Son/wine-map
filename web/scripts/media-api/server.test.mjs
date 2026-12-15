import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { chmod, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { startServer } from './server.mjs';
import { initToken } from './token.mjs';

const token = randomUUID();
const body = JSON.stringify({
  format: 'mp4', width: 1080, height: 1920, duration: 2,
  scene: { camera: { center: [3.8, 47.8], zoom: 14, pitch: 60, bearing: 0 } },
});

let server;
afterEach(async () => {
  if (server) {
    await new Promise(resolve => server.close(resolve));
    server = undefined;
  }
});

async function start(renderer, ttl) {
  server = startServer({ token, port: 0, renderer, ttl });
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return (path, data, bearer = token) => fetch(origin + path, {
    headers: bearer ? { Authorization: 'Bearer ' + bearer } : {},
    method: data === undefined ? 'GET' : 'POST', body: data,
  });
}

it('authenticates before routing, parsing, checking job state or sending files', async () => {
  const renderer = vi.fn(async (_, file, progress) => {
    await writeFile(file, 'movie');
    progress(60);
  });
  const request = await start(renderer);
  const accepted = await request('/v1/renders', body);
  expect(accepted.status).toBe(202);
  const job = await accepted.json();
  const path = '/v1/renders/' + job.id;
  expect(job).toEqual({ id: expect.any(String), status: 'running', frame: 0, totalFrames: 60 });
  await vi.waitFor(async () => {
    expect(await (await request(path)).json()).toEqual({ ...job, status: 'completed', frame: 60 });
  });

  for (const [url, data] of [['/health'], ['/unknown'], ['/v1/renders', 'bad'], [path], [path + '/file']]) {
    for (const bearer of [null, randomUUID(), token + 'x']) {
      const response = await request(url, data, bearer);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: 'Unauthorized' });
    }
  }
  expect((await request('/unknown')).status).toBe(404);
  expect(await (await request('/health')).json()).toEqual({ busy: false });
  const download = await request(path + '/file');
  expect(download.headers.get('content-type')).toBe('video/mp4');
  expect(await download.text()).toBe('movie');
  expect(renderer).toHaveBeenCalledOnce();
});

it('warns on wide camera/endCamera rotation in both responses without logging the request', async () => {
  const request = await start(async (_, file) => writeFile(file, 'movie'));
  const input = JSON.parse(body);
  input.scene.camera.zoom = 10;
  input.scene.endCamera = { ...input.scene.camera, bearing: 30 };
  input.scene.annotations = [{ id: 'pin', title: 'pin', memo: 'private note', position: [3, 47] }];
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const accepted = await request('/v1/renders', JSON.stringify(input));
    expect(accepted.status).toBe(202);
    const { id, warnings } = await accepted.json();
    expect(warnings).toEqual([{ code: 'WIDE_ROTATION', t: 0, message: expect.stringContaining('12') }]);
    expect(log).toHaveBeenCalledWith(warnings[0]);
    await vi.waitFor(async () => {
      expect(await (await request('/v1/renders/' + id)).json()).toMatchObject({ status: 'completed', warnings });
    });
  } finally {
    log.mockRestore();
  }
});

it('rejects invalid JSON and invalid render requests without echoing credentials', async () => {
  const renderer = vi.fn();
  const request = await start(renderer);
  for (const data of [token, '{}', JSON.stringify({ [token]: true }), 'x'.repeat(1024 * 1024 + 1)]) {
    const response = await request('/v1/renders', data);
    expect(response.status).toBe(400);
    expect((await response.text()).includes(token)).toBe(false);
  }
  expect(renderer).not.toHaveBeenCalled();
});

it('exposes progress, refuses a queue and releases the renderer after failure', async () => {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const renderer = vi.fn(async (_, file, progress) => {
    progress(23);
    await wait;
    throw new Error(token);
  });
  const request = await start(renderer);
  const { id } = await (await request('/v1/renders', body)).json();
  const path = '/v1/renders/' + id;
  await vi.waitFor(async () => expect((await (await request(path)).json()).frame).toBe(23));
  expect((await request(path + '/file')).status).toBe(409);
  expect((await request('/v1/renders', body)).status).toBe(429);
  expect(renderer).toHaveBeenCalledOnce();
  release();
  await vi.waitFor(async () => {
    expect(await (await request(path)).json()).toMatchObject({ status: 'failed', error: 'Render failed' });
  });
  expect((await request('/v1/renders', body)).status).toBe(202);
  await vi.waitFor(() => expect(renderer).toHaveBeenCalledTimes(2));
});

it('expires the job and removes its output', async () => {
  let output;
  const request = await start(async (_, file) => {
    output = file;
    await writeFile(file, 'movie');
  }, 50);
  const { id } = await (await request('/v1/renders', body)).json();
  await vi.waitFor(async () => {
    expect((await request('/v1/renders/' + id)).status).toBe(404);
    await expect(stat(output)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

it('rejects non-loopback addresses and map credentials', () => {
  for (const host of ['0.0.0.0', 'localhost', '::1', '']) {
    expect(() => startServer({ token, host })).toThrow('127.0.0.1');
  }
  for (const mapUrl of ['http://127.0.0.1.example.org', 'http://127.0.0.1@localhost', 'http://localhost', 'http://127.0.0.1/?q']) {
    expect(() => startServer({ token, mapUrl })).toThrow('127.0.0.1');
  }
});

it('initializes a private token once and refuses an insecure existing file', async () => {
  const dir = await mkdtemp('/tmp/winegis-token-test-');
  const file = join(dir, 'token');
  try {
    initToken(file);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    const original = await readFile(file);
    expect(original.length).toBeGreaterThan(32);
    initToken(file);
    expect(original.equals(await readFile(file))).toBe(true);
    await chmod(file, 0o644);
    expect(() => initToken(file)).toThrow('0600');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

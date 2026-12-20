import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readdirSync, statSync, rmSync, createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDriver } from './drive.mjs';
import { clip } from './scenes.mjs';
import { token } from './token.mjs';

const day = 86400000;

async function payload(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 256 * 1024) throw new Error('too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function recorderServer({ driver, secret, dir, now = Date.now }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const auth = Buffer.from('Bearer ' + secret);
  const jobs = new Map();
  const stop = new AbortController();
  const path = id => join(dir, id + '.mp4');
  let active;

  function cleanup() {
    const cutoff = now() - day;
    for (const [id, job] of jobs) {
      if (job.finished <= cutoff) {
        rmSync(path(id), { force: true });
        jobs.delete(id);
      }
    }
    // Job metadata is memory-only. Also expire orphaned files after restarts.
    for (const name of readdirSync(dir)) {
      if (!/^[a-f0-9-]{36}\.mp4$/.test(name) || jobs.has(name.slice(0, -4))) continue;
      const file = join(dir, name);
      if (statSync(file, { throwIfNoEntry: false })?.mtimeMs <= cutoff) rmSync(file, { force: true });
    }
  }
  cleanup();
  const timer = setInterval(() => {
    try { cleanup(); } catch { console.error('Clip cleanup failed; retrying next minute'); }
  }, 60000).unref();

  async function run(job, input) {
    job.status = 'recording';
    try {
      job.probe = await driver.record(input, path(job.id), stop.signal);
      job.status = 'completed';
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof Error ? error.message.split('\n')[0].slice(0, 240) : 'Recording failed';
      try { rmSync(path(job.id), { force: true }); }
      catch { console.error('Could not remove partial clip; will retry at expiry'); }
    } finally {
      job.finished = now();
    }
  }

  async function handle(req, res) {
    const send = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    if (req.method === 'GET' && req.url === '/health') return send(200, await driver.health(stop.signal));
    const actual = Buffer.from(req.headers.authorization ?? '');
    if (actual.length !== auth.length || !timingSafeEqual(actual, auth)) return send(401, { error: 'Unauthorized' });
    if (req.method === 'POST' && req.url === '/v1/clips') {
      const result = clip.safeParse(await payload(req).catch(() => null));
      if (!result.success) {
        const issue = result.error.issues[0];
        return send(400, { error: issue.path.join('.') + ': ' + issue.message });
      }
      if (active) return send(429, { error: 'Recorder busy' });
      const job = { id: randomUUID(), status: 'queued' };
      jobs.set(job.id, job);
      send(202, job);
      active = run(job, result.data).finally(() => { active = null; });
      return;
    }
    const match = req.url.match(/^\/v1\/clips\/([a-f0-9-]+)(\/file)?$/);
    const job = match && jobs.get(match[1]);
    if (req.method !== 'GET' || !job) return send(404, { error: 'Unknown clip' });
    if (!match[2]) {
      const { id, status, probe, error } = job;
      return send(200, { id, status, probe, error });
    }
    if (job.status !== 'completed') return send(409, { error: 'Clip not ready' });
    const file = path(job.id);
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': statSync(file).size });
    await pipeline(createReadStream(file), res);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (res.headersSent) res.destroy();
      else res.writeHead(500).end();
    });
  });
  server.on('close', () => clearInterval(timer));
  async function shutdown() {
    stop.abort();
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    await Promise.allSettled([closed, active]);
  }
  return { server, cleanup, shutdown };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, shutdown } = recorderServer({
    driver: createDriver(), secret: token(true), dir: join(homedir(), '.cache', 'winegis', 'clips'),
  });
  server.listen(Number(process.env.WINEGIS_RECORDER_PORT || 18790), '127.0.0.1', () => {
    console.log('WineGIS recorder listening on 127.0.0.1:' + server.address().port);
  });
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

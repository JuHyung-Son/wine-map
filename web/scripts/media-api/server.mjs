import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { cameraWarnings } from './camera.mjs';
import { parseRequest } from './contract.mjs';
import { loadToken } from './token.mjs';

const loopback = '127.0.0.1';
const digest = value => createHash('sha256').update(value).digest();

async function readRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Request exceeds 1 MiB');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new Error('Invalid JSON');
  }
  return parseRequest(body);
}

export function startServer({
  token, host = loopback, port = 8787, mapUrl = 'http://127.0.0.1:8090',
  renderer, ttl = 60 * 60 * 1000,
}) {
  if (host !== loopback) throw new Error('Must bind to 127.0.0.1');
  const address = /^http:\/\/127\.0\.0\.1(?::(\d{1,5}))?\/?$/.exec(mapUrl);
  if (!address || Number(address[1]) === 0 || Number(address[1]) > 65535) {
    throw new Error('Expected http://127.0.0.1[:port]');
  }
  if (!token || /\s/.test(token)) throw new Error('Invalid token');
  const expected = digest('Bearer ' + token);
  const jobs = new Map();
  let busy = false;

  const safe = (message, fallback) =>
    typeof message === 'string' && !message.includes(token) ? message : fallback;

  async function run(job, request) {
    busy = true;
    try {
      job.dir = await mkdtemp('/tmp/winegis-render-');
      job.file = join(job.dir, 'map.' + request.format);
      await renderer(request, job.file, frame => { job.state.frame = frame; }, mapUrl);
      job.size = (await stat(job.file)).size;
      if (!job.size) throw new Error('Empty output');
      job.state.status = 'completed';
    } catch (error) {
      job.state.status = 'failed';
      job.state.error = safe(error?.publicMessage, 'Render failed');
    } finally {
      busy = false;
      if (server.listening) job.timer = setTimeout(() => expire(job), ttl).unref();
      else expire(job);
    }
  }

  function expire(job) {
    clearTimeout(job.timer);
    jobs.delete(job.state.id);
    if (job.dir) rm(job.dir, { recursive: true, force: true }).catch(() => console.error('Render cleanup failed'));
  }

  const server = createServer(async (req, res) => {
    const json = (code, body) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    res.setHeader('Cache-Control', 'no-store');
    if (!timingSafeEqual(expected, digest(req.headers.authorization || ''))) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      return json(401, { error: 'Unauthorized' });
    }
    if (req.method === 'GET' && req.url === '/health') return json(200, { busy });
    if (req.method === 'POST' && req.url === '/v1/renders') {
      if (busy) return json(429, { error: 'Renderer busy' });
      let request;
      try {
        request = await readRequest(req);
      } catch (error) {
        req.resume();
        return json(400, { error: safe(error.message, 'Invalid request') });
      }
      // Another request can start rendering while this body is in flight.
      if (busy) return json(429, { error: 'Renderer busy' });
      const totalFrames = request.format === 'png' ? 1 : Math.round(request.duration * 30);
      const state = { id: randomUUID(), status: 'running', frame: 0, totalFrames };
      const warnings = cameraWarnings(request.scene);
      if (warnings.length) {
        state.warnings = warnings;
        for (const warning of warnings) console.warn(warning);
      }
      const job = { state, format: request.format };
      jobs.set(state.id, job);
      void run(job, request);
      return json(202, state);
    }

    const match = /^\/v1\/renders\/([^/]+)(\/file)?$/.exec(req.url);
    const job = match && jobs.get(match[1]);
    if (req.method !== 'GET' || !job) return json(404, { error: 'Not found' });
    if (!match[2]) return json(200, job.state);
    if (job.state.status !== 'completed') return json(409, { error: 'File not ready' });
    res.writeHead(200, {
      'Content-Type': job.format === 'png' ? 'image/png' : 'video/mp4',
      'Content-Length': job.size,
      'Content-Disposition': 'attachment; filename="' + job.state.id + '.' + job.format + '"',
    });
    await pipeline(createReadStream(job.file), res).catch(() => res.destroy());
  });
  server.on('close', () => jobs.forEach(job => {
    if (job.state.status !== 'running') expire(job);
  }));
  return server.listen(port, host);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const token = loadToken();
    // Do not pass the API credential to Chromium or ffmpeg.
    delete process.env.WINEGIS_MEDIA_API_TOKEN;
    const { render } = await import('./renderer.mjs');
    const server = startServer({
      renderer: render, token, host: process.env.MEDIA_API_HOST,
      port: Number(process.env.MEDIA_API_PORT ?? 8787), mapUrl: process.env.WINEGIS_MAP_URL,
    });
    server.on('listening', () => console.log('WineGIS media API http://127.0.0.1:' + server.address().port));
    server.on('error', () => { console.error('Cannot listen on local port'); process.exitCode = 1; });
    process.once('SIGTERM', () => server.close());
    process.once('SIGINT', () => server.close());
  } catch {
    console.error('Cannot start media API. Check token (0600), port and loopback addresses.');
    process.exitCode = 1;
  }
}

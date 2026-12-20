import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { open, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { clip } from './scenes.mjs';
import { token } from './token.mjs';

const base = process.env.WINEGIS_RECORDER_URL || 'http://127.0.0.1:18790';
const headers = { Authorization: 'Bearer ' + token() };
const server = new McpServer({ name: 'winegis-recorder', version: '1.0.0' });
const id = z.uuid();
const result = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });

async function request(path, signal, data) {
  const response = await fetch(new URL('/v1/clips' + path, base), {
    signal, redirect: 'error', headers: { ...headers, 'Content-Type': 'application/json' },
    method: data ? 'POST' : 'GET', body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Recorder HTTP ' + response.status);
  return response;
}

async function status(id, signal) {
  return (await request('/' + id, signal)).json();
}

server.registerTool('record_winegis_clip', {
  description: 'Record WineGIS scenes in real time. Set wait=false to poll by ID later.',
  inputSchema: { ...clip.shape, wait: z.boolean().default(true) },
}, async ({ wait: blocking, ...input }, { signal }) => {
  let job = await (await request('', signal, input)).json();
  while (blocking && ['queued', 'recording'].includes(job.status)) {
    await wait(1000, undefined, { signal });
    job = await status(id.parse(job.id), signal);
  }
  return result(job);
});

server.registerTool('get_winegis_clip', {
  description: 'Get recording status and video metadata.', inputSchema: { id },
}, async ({ id }, { signal }) => result(await status(id, signal)));

server.registerTool('fetch_winegis_clip', {
  description: 'Download a completed MP4 to a new local file. Does not overwrite.',
  inputSchema: { id, dest_path: z.string().min(1) },
}, async ({ id, dest_path }, { signal }) => {
  const response = await request('/' + id + '/file', signal);
  const file = await open(dest_path, 'wx', 0o600).catch(async error => {
    await response.body.cancel();
    throw error;
  });
  try {
    await pipeline(response.body, file.createWriteStream(), { signal });
  } catch (error) {
    await unlink(dest_path);
    throw error;
  }
  return result({ id, dest_path });
});

await server.connect(new StdioServerTransport());

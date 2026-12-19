import { afterEach, expect, it, vi } from 'vitest';
import { viewLink } from './ShareActions';

const raw = 'https://example.org/?view=1,2,3&scene=%7B%7D';
afterEach(() => { vi.unstubAllGlobals(); });

it('posts only the scene query and returns a same-origin short link', async () => {
  const post = vi.fn().mockResolvedValue(Response.json({id:'Abcd1234Abcd1234'}));
  vi.stubGlobal('fetch', post);
  expect(await viewLink(raw)).toBe('https://example.org/s/Abcd1234Abcd1234');
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/shares', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({query:new URL(raw).search}),
  });
});

it.each([
  () => Promise.reject(new Error('offline')),
  () => new Response(null, {status:503}),
  () => new Response('invalid'),
  () => Response.json({id:'../invalid'}),
])('keeps the full link when shortening fails (%#)', async fetch => {
  vi.stubGlobal('fetch', fetch);
  expect(await viewLink(raw)).toBe(raw);
});

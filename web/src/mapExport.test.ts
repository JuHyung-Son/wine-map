import { expect, it } from 'vitest';
import { fitCrop, moveCrop, resizeCrop } from './mapExport';
it('fits all output ratios inside the source without distortion', () => {
  for (const ratio of [1, 16/9, 9/16, 1440/900]) {
    const c = fitCrop(1440, 900, ratio);
    expect(c.w/c.h).toBeCloseTo(ratio); expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.x+c.w).toBeLessThanOrEqual(1440); expect(c.y+c.h).toBeLessThanOrEqual(900);
  }
});
it('clamps movement and resizes from every corner without losing the ratio', () => {
  const c = { x: 100, y: 100, w: 320, h: 180 };
  expect(moveCrop(c,-999,999,800,600)).toEqual({ ...c, x:0,y:420 });
  for (const corner of ['nw','ne','sw','se'] as const) for (const d of [-1000,-20,20,1000]) {
    const r=resizeCrop(c,corner,d,d,800,600,16/9);
    expect(r.w/r.h).toBeCloseTo(16/9); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x+r.w).toBeLessThanOrEqual(800); expect(r.y+r.h).toBeLessThanOrEqual(600);
  }
});
it('allows independent width and height in free mode', () => {
  expect(resizeCrop({x:0,y:0,w:400,h:300},'se',100,-50,800,600,0)).toEqual({x:0,y:0,w:500,h:250});
});
it('keeps every export UI message in both language catalogs', async () => {
  const en = (await import('./locales/en.json')).default as Record<string, string>;
  const ko = (await import('./locales/ko.json')).default as Record<string, string>;
  const sources = import.meta.glob('./components/MapExport.tsx', { eager: true, query: '?raw', import: 'default' });
  let count = 0;
  for (const source of Object.values(sources)) for (const match of String(source).matchAll(/translate\('([^']*)'\)/g)) {
    expect(en[match[1]], match[1]).toBeTruthy(); expect(en[match[1]], match[1]).not.toMatch(/[가-힣]/);
    expect(ko[match[1]], match[1]).toBeTruthy(); count++;
  }
  expect(count).toBeGreaterThan(10);
});

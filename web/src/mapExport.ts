import { PALETTE } from './map/cartography';
import type { LegendRow } from './regions';
import type { Map as MLMap } from 'maplibre-gl';
import { fullPixelRatio, mapPixelRatio } from './map/pixelRatio';

export interface Crop { x: number; y: number; w: number; h: number }
export type Corner = 'nw' | 'ne' | 'sw' | 'se';
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export function fitCrop(w: number, h: number, ratio: number): Crop {
  const cw = Math.min(w, h * ratio), ch = cw / ratio;
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}
export function moveCrop(c: Crop, dx: number, dy: number, w: number, h: number): Crop {
  return { ...c, x: clamp(c.x + dx, 0, w - c.w), y: clamp(c.y + dy, 0, h - c.h) };
}
export function resizeCrop(c: Crop, corner: Corner, dx: number, dy: number, w: number, h: number, ratio: number): Crop {
  const left = corner.includes('w'), top = corner.includes('n');
  const ax = left ? c.x + c.w : c.x, ay = top ? c.y + c.h : c.y;
  const maxW = left ? ax : w - ax, maxH = top ? ay : h - ay;
  let cw = clamp(c.w + (left ? -dx : dx), Math.min(64, maxW), maxW);
  let ch = clamp(c.h + (top ? -dy : dy), Math.min(64, maxH), maxH);
  if (ratio) {
    const requested = Math.abs(dx) >= Math.abs(dy) ? cw : ch * ratio;
    cw = clamp(requested, Math.min(64, maxW, maxH * ratio), Math.min(maxW, maxH * ratio));
    ch = cw / ratio;
  }
  return { x: left ? ax - cw : ax, y: top ? ay - ch : ay, w: cw, h: ch };
}

// A failed source can count as loaded in MapLibre. Do not export that session
// as a complete map. A successfully rebuilt style or reload starts a new session.
const failedMaps = new WeakSet<MLMap>();
export function watchExportErrors(map: MLMap) {
 map.on('error', () => failedMaps.add(map));
 // A successfully rebuilt style is a new capture session; past regions must not poison it.
 map.on('style.load', () => failedMaps.delete(map));
}
/** Another basemap is a new capture session too; the errors of the hidden one must not poison it. */
export const forgetExportErrors = (map: MLMap) => { failedMaps.delete(map); };

/** The wind, cloud and mist that lie over the map as elements of their own, or null without any. */
function weatherOver(map: MLMap) {
  const app = map.getContainer().parentElement?.closest('.app');
  const haze = app?.querySelector<HTMLElement>('.weather-haze'), wind = app?.querySelector<HTMLCanvasElement>('.wind-flow');
  return haze || wind ? { haze, wind } : null;
}
/** Draws what weatherOver finds. One unit of `ctx` is a CSS pixel of the map. */
export function drawWeather(ctx: CanvasRenderingContext2D, map: MLMap) {
  const over = weatherOver(map);
  if (!over) return;
  const { haze, wind } = over;
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  if (haze) {
    const style = getComputedStyle(haze), color = (name: string) => style.getPropertyValue(name).trim();
    const mist = ctx.createLinearGradient(0, 0, 0, height);
    mist.addColorStop(0, color('--top')); mist.addColorStop(1, color('--bottom'));
    for (const fill of [color('--cloud'), mist]) { ctx.fillStyle = fill; ctx.fillRect(0, 0, width, height); }
    const drift = haze.firstElementChild;
    if (drift) {
      const puff = color('--puff'), clear = puff.replace(/[\d.]+\)$/, '0)');
      // The tile of WeatherFx.css, wherever its animation has it now.
      for (let x = drift.getBoundingClientRect().left - haze.getBoundingClientRect().left; x < width; x += 900) {
        const cloudlet = ctx.createRadialGradient(x + 450, height * .35, 0, x + 450, height * .35, 450);
        cloudlet.addColorStop(0, puff); cloudlet.addColorStop(1, clear);
        ctx.fillStyle = cloudlet; ctx.fillRect(x, 0, 900, height);
      }
    }
  }
  if (wind?.width && wind.height) ctx.drawImage(wind, 0, 0, width, height);
}

/** Longer than MapLibre's label fades and paint transitions (300 ms each). */
const STEADY_MS = 1000;
/** `overlays` adds the pins and the weather; `weather` is a picture of the latter taken earlier. */
export function captureMap(map: MLMap, signal: AbortSignal, overlays = false, weather?: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    let steadySince: number | undefined;
    const cleanup = () => { clearTimeout(timer); map.off('render', steady); map.off('render', render); map.off('idle', ready); map.off('error', fail); signal.removeEventListener('abort', fail); };
    const fail = () => { cleanup(); reject(new Error('capture')); };
    const ready = () => { map.once('render', render); map.triggerRepaint(); };
    // Time playback changes the style every few frames, so "idle" may never come. The picture is just as complete
    // once every tile has been there for a while and the camera rests.
    const steady = () => {
      if (!map.loaded() || !map.areTilesLoaded() || map.isMoving()) { steadySince = undefined; return; }
      steadySince ??= performance.now();
      if (performance.now() - steadySince >= STEADY_MS) render();
    };
    const render = () => {
      if (failedMaps.has(map)) return fail();
      if (!map.loaded() || !map.areTilesLoaded() || map.isMoving()) {
        map.once('idle', ready);
        return;
      }
      try {
        const source = map.getCanvas(), copy = document.createElement('canvas');
        copy.width = source.width; copy.height = source.height;
        // Copy synchronously in render, before WebGL clears its drawing buffer.
        const ctx = copy.getContext('2d');
        if (!ctx || !copy.width || !copy.height) return fail();
        ctx.drawImage(source, 0, 0);
        if (overlays) {
          const bounds = source.getBoundingClientRect();
          // DOM marker positions include MapLibre's terrain projection and anchor offsets.
          for (const marker of map.getContainer().querySelectorAll<HTMLElement>('.annotation-marker')) {
            const svg = marker.querySelector('svg'), path = svg?.querySelector('path');
            if (!svg || !path) continue;
            const style = getComputedStyle(marker), rect = svg.getBoundingClientRect();
            if (style.visibility === 'hidden' || style.display === 'none' || !rect.width) continue;
            ctx.save();
            ctx.scale(source.width / bounds.width, source.height / bounds.height);
            ctx.translate(rect.left - bounds.left, rect.top - bounds.top);
            ctx.scale(rect.width / 32, rect.height / 40);
            ctx.globalAlpha = Number(style.opacity);
            ctx.fillStyle = style.color; ctx.strokeStyle = 'white'; ctx.lineWidth = 2;
            const outline = new Path2D(path.getAttribute('d')!);
            ctx.fill(outline); ctx.stroke(outline);
            ctx.beginPath(); ctx.arc(16, 15, 5, 0, Math.PI * 2); ctx.fillStyle = 'white'; ctx.fill();
            ctx.restore();
          }
          if (weather) ctx.drawImage(weather, 0, 0, copy.width, copy.height);
          else if (weatherOver(map)) {
            ctx.save();
            ctx.scale(source.width / source.clientWidth, source.height / source.clientHeight);
            drawWeather(ctx, map);
            ctx.restore();
          }
        }
        ctx.getImageData(0, 0, 1, 1); // Reject a canvas tainted by a non-CORS source.
        cleanup(); resolve(copy);
      } catch { fail(); }
    };
    const timer = setTimeout(fail, 20000);
    map.on('render', steady); map.once('idle', ready); map.on('error', fail); signal.addEventListener('abort', fail, { once: true });
    if (signal.aborted) fail(); else map.triggerRepaint();
  });
}

// Ask WebGL for more pixels, not a stretched copy of the current frame.
export async function capturePNG(map: MLMap, signal: AbortSignal, scale = 2) {
  signal.throwIfAborted();
  const { clientWidth, clientHeight } = map.getCanvas();
  const ratio = Math.min(scale, 4096 / Math.max(clientWidth, clientHeight));
  if (ratio <= map.getPixelRatio()) return captureMap(map, signal, true);

  // The new size restarts the wind, which would leave its canvas empty.
  let weather: HTMLCanvasElement | undefined;
  if (weatherOver(map)) {
    weather = document.createElement('canvas');
    weather.width = Math.round(clientWidth * ratio); weather.height = Math.round(clientHeight * ratio);
    const ctx = weather.getContext('2d')!;
    ctx.scale(ratio, ratio);
    drawWeather(ctx, map);
  }
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    map.setPixelRatio(mapPixelRatio(!!map.getTerrain())); // 3D may have been switched on or off meanwhile
  };
  signal.addEventListener('abort', restore, { once: true });
  try {
    map.setPixelRatio(ratio);
    return await captureMap(map, signal, true, weather);
  } finally {
    signal.removeEventListener('abort', restore);
    restore();
  }
}

export function mapCredits(map: MLMap, renderedSources?: ReadonlySet<string>): string {
  const style = map.getStyle(), zoom = map.getZoom();
  const visible = new Set(style.layers.filter(l => l.layout?.visibility !== 'none' && zoom >= (l.minzoom ?? 0) && zoom < (l.maxzoom ?? 24)).flatMap(l => 'source' in l ? [l.source] : []));
  const terrain = map.getTerrain();
  if (terrain) visible.add(terrain.source);
  const credits = Object.entries(style.sources).flatMap(([id, source]) => {
    if (!visible.has(id)) return [];
    // Enabled overlays can span many countries. Raster and DEM sources have no queryable features.
    if (renderedSources && (source.type === 'vector' || source.type === 'geojson') && !renderedSources.has(id)) return [];
    if (!('attribution' in source) || !source.attribution) return [];
    const el = document.createElement('div'); el.innerHTML = source.attribution;
    // A printed OSM work needs a readable copyright URL, not just an embedded link.
    const text = el.textContent?.trim() ?? '';
    return text ? [text] : [];
  });
  const unique = [...new Set(credits)];
  if (unique.some(x => /OpenStreetMap|OSM/.test(x))) unique.push('openstreetmap.org/copyright');
  return unique.join(' · ');
}

export function drawExport(source: HTMLCanvasElement, crop: Crop, credits: string, note: string, showCredits = false, out = document.createElement('canvas'), overlay?: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement | null {
  // Recording reuses its canvas; resetting width/height reallocates the backing buffer.
  if (out.width !== Math.round(crop.w)) out.width = Math.round(crop.w);
  if (out.height !== Math.round(crop.h)) out.height = Math.round(crop.h);
  if (out.width < 160 || out.height < 120) return null;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
  overlay?.(ctx);
  if (!showCredits) return out;
  return drawAttributionBar(out, [`WineGIS · winegis.com | ${note} | ${credits}`]);
}

export function drawAttributionBar(out: HTMLCanvasElement, parts: string[]): HTMLCanvasElement | null {
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.font = '12px sans-serif';
  const lines: string[] = [];
  let line = '';
  for (const char of parts.filter(Boolean).join(' · ')) {
    if (ctx.measureText(line + char).width > out.width - 20) {
      const space = line.lastIndexOf(' ');
      const split = space > 0 ? space + 1 : line.length;
      lines.push(line.slice(0, split));
      line = line.slice(split);
    }
    line += char;
  }
  if (line) lines.push(line);
  const height = lines.length * 16 + 12;
  if (height > out.height / 2) return null;
  ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fillRect(0, out.height - height, out.width, height);
  ctx.fillStyle = '#25302d';
  lines.forEach((text, i) => ctx.fillText(text, 10, out.height - height + 19 + i * 16));
  return out;
}

// captureMap already returns a full-resolution copy. Stamp it in place.
export async function quickExport(map: MLMap, signal: AbortSignal, footerLines: string[]): Promise<Blob> {
  const canvas = await capturePNG(map, signal, fullPixelRatio());
  signal.throwIfAborted();
  const credits = mapCredits(map, new Set(map.queryRenderedFeatures().map(feature => feature.source)));
  if (!credits || !drawAttributionBar(canvas, ['winegis.com', 'Data: ' + credits, ...footerLines])) {
    throw new Error('capture');
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('encode')), 'image/png');
  });
}

export interface PNGCaption {
  title: string;
  basemap: string;
  partnerLabel?: string;
  swatches: [string, string][];
}

export function activeSwatches(rows: LegendRow[], hidden: string[]) {
  return rows.flatMap(row => row.items.filter(([color]) => {
    const key = row.toggleKeys?.[color];
    return !key || !hidden.includes(key);
  }));
}

export function composePNG(source: HTMLCanvasElement, crop: Crop, credits: string, caption: PNGCaption) {
  const out = drawExport(source, crop, '', '');
  const ctx = out?.getContext('2d');
  if (!out || !ctx) return null;
  const { title, basemap, partnerLabel, swatches } = caption;
  if (!drawAttributionBar(out, ['winegis.com', partnerLabel ?? '', basemap, credits])) return null;

  const size = Math.max(12, Math.min(22, Math.round(out.width / 100)));
  const line = size * 1.6;
  ctx.font = `${size}px sans-serif`;
  let x = size, y = line * 2;
  const entries = swatches.map(([color, label]) => {
    const width = size * 2.5 + ctx.measureText(label).width;
    if (x > size && x + width > out.width) {
      x = size;
      y += line;
    }
    const entry = { x, y, color, label };
    x += width;
    return entry;
  });
  const height = entries.length ? y + size : line + size;
  if (height > out.height / 2) return null;
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillRect(0, 0, out.width, height);
  for (const entry of entries) {
    ctx.fillStyle = entry.color;
    ctx.fillRect(entry.x, entry.y - size * .8, size, size);
    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillText(entry.label, entry.x + size * 1.4, entry.y, out.width - size * 3);
  }
  ctx.fillStyle = PALETTE.wine;
  ctx.font = `bold ${size * 1.3}px serif`;
  ctx.fillText(title, size, line, out.width - size * 2);
  return out;
}

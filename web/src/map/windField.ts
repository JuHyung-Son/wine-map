import type { Map as MLMap } from "maplibre-gl";
import { isSeasonDate, type SunDay } from "./sunlight";

export interface WindGrid { west: number; south: number; step: number; cols: number; rows: number }
export interface WindBounds { west: number; south: number; east: number; north: number }

const STEPS = [0.25, 0.5, 1, 2.5, 5, 10];
const MAX_SIDE = 6, MAX_POINTS = 24, MAX_LAT = 85;
const HOUR = 3600;
const RADIANS = Math.PI / 180;
const TILE = 512;

/** Degrees east of `west`, 0..360, so a grid and a view on either side of the dateline still line up. */
const eastOf = (lng: number, west: number) => {
  const offset = ((lng - west) % 360 + 360) % 360;
  // Rounding can put a point on the west edge just outside it.
  return offset > 360 - 1e-9 ? 0 : offset;
};

/** The finest lattice the server accepts that covers the view, or null when the view is too wide. */
export function windGrid({ west, south, east, north }: WindBounds): WindGrid | null {
  const span = east - west;
  const start = eastOf(west, -180) - 180;
  const bottom = Math.max(-MAX_LAT, south), top = Math.min(MAX_LAT, north);
  if (!(span >= 0 && bottom <= top)) return null;
  for (const step of STEPS) {
    const col = Math.floor(start / step), row = Math.floor(bottom / step);
    const cols = Math.max(2, Math.ceil((start + span) / step) - col + 1);
    const rows = Math.max(2, Math.ceil(top / step) - row + 1);
    if (cols > MAX_SIDE || rows > MAX_SIDE || cols * rows > MAX_POINTS) continue;
    // A view exactly on the last row needs the row below it, not one past the limit.
    const base = (row + rows - 1) * step > MAX_LAT ? row - 1 : row;
    if (base * step < -MAX_LAT || top > (base + rows - 1) * step) continue;
    return { west: col * step, south: base * step, step, cols, rows };
  }
  return null;
}

/** True when `grid` still serves this view at a detail close to what the view would ask for now. */
export function gridCovers(grid: WindGrid, view: WindBounds, wanted: WindGrid): boolean {
  const x = eastOf(view.west, grid.west);
  return Math.abs(STEPS.indexOf(grid.step) - STEPS.indexOf(wanted.step)) <= 1
    && x + view.east - view.west <= (grid.cols - 1) * grid.step
    && Math.max(-MAX_LAT, view.south) >= grid.south
    && Math.min(MAX_LAT, view.north) <= grid.south + (grid.rows - 1) * grid.step;
}

type Series = (number | null)[][];
/**
 * /api/wind: one UTC day of hours, or the day's one mean before 2001, per lattice point, row by row from the south-west.
 * km/h, degrees the wind comes from, null where nobody has data yet.
 */
export interface WindHours { time: number[]; speed: Series; direction: Series }

/** Daily means belong to the chosen local day, which can fall on another UTC day than the instant does. */
export const windInstant = (date: SunDay, instant: number) =>
  !isSeasonDate(date) && date < "2001-01-01" ? Date.parse(date) : instant;

export const utcDate = (instant: number) => new Date(instant).toISOString().slice(0, 10);

export async function fetchWind({ west, south, step, cols, rows }: WindGrid, date: string, signal: AbortSignal): Promise<WindHours> {
  const response = await fetch(`/api/wind?west=${west}&south=${south}&step=${step}&cols=${cols}&rows=${rows}&date=${date}`, { signal });
  if (!response.ok) throw new Error(`wind: ${response.status}`);
  const data = await response.json();
  const hours = data?.time?.length;
  const complete = (series: unknown) => Array.isArray(series) && series.length === cols * rows
    && series.every(point => point?.length === hours);
  if (!hours || !complete(data.speed) || !complete(data.direction)) throw new Error("wind: body");
  return data;
}

/** Values on a regular lattice, NaN where unknown. u is east and v is north on the ground; x is right and y is down on screen. */
interface Lattice { cols: number; rows: number }

/** Bilinear value at lattice position x, y. NaN outside, and in any cell with an unknown corner. */
function blend(values: Float32Array, { cols, rows }: Lattice, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x <= cols - 1 && y <= rows - 1)) return NaN;
  const col = Math.min(cols - 2, Math.floor(x)), row = Math.min(rows - 2, Math.floor(y));
  const fx = x - col, fy = y - row, i = row * cols + col;
  return (values[i] * (1 - fx) + values[i + 1] * fx) * (1 - fy)
    + (values[i + cols] * (1 - fx) + values[i + cols + 1] * fx) * fy;
}

export interface GroundWind extends Lattice { grid: WindGrid; u: Float32Array; v: Float32Array }

/** Wind at a UTC instant (ms). Past the last hour of the day it holds that hour. */
export function groundWind(grid: WindGrid, hours: WindHours, instant: number): GroundWind {
  const { cols, rows } = grid;
  const at = Math.min(hours.time.length - 1, Math.max(0, (instant / 1000 - hours.time[0]) / HOUR));
  const before = Math.floor(at), after = Math.ceil(at), late = at - before;
  const u = new Float32Array(cols * rows), v = new Float32Array(cols * rows);
  // Directions cannot be averaged: 350 and 10 degrees would give a south wind.
  for (const [hour, weight] of [[before, 1 - late], [after, late]]) {
    for (let i = 0; i < u.length; i++) {
      const speed = hours.speed[i][hour] ?? NaN, from = (hours.direction[i][hour] ?? NaN) * RADIANS;
      u[i] -= speed * Math.sin(from) * weight;
      v[i] -= speed * Math.cos(from) * weight;
    }
  }
  return { grid, cols, rows, u, v };
}

export function windAt(wind: GroundWind, lng: number, lat: number): { u: number; v: number } | null {
  const { west, south, step } = wind.grid;
  const x = eastOf(lng, west) / step, y = (lat - south) / step;
  const u = blend(wind.u, wind, x, y);
  return Number.isNaN(u) ? null : { u, v: blend(wind.v, wind, x, y) };
}

/**
 * The ground as a flat plane at the map centre's elevation, seen by the current camera. map.unproject
 * walks a ray through the 3D terrain on every call, and the slopes it hits would make regional wind jitter.
 */
export interface GroundView {
  width: number; height: number;
  /** Screen position of the map centre, and the first row below the horizon. */
  x: number; y: number; top: number;
  /** Pixels from the camera to the centre. */
  distance: number;
  /** Radians. */
  pitch: number; bearing: number;
  /** Centre in world pixels, y down, for a world this wide. */
  worldX: number; worldY: number; worldSize: number;
}

export type Camera = Pick<MLMap, "getCenter" | "getZoom" | "getPitch" | "getBearing" | "getPadding" | "getVerticalFieldOfView">;

export function groundView(map: Camera, width: number, height: number): GroundView {
  const { lng, lat } = map.getCenter(), { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding();
  const degrees = map.getPitch(), pitch = degrees * RADIANS;
  const worldSize = TILE * 2 ** map.getZoom();
  const distance = 0.5 * height / Math.tan(map.getVerticalFieldOfView() * RADIANS / 2);
  // MapLibre starts its sky at this line, a little below the true horizon.
  const horizon = distance * Math.min(Math.tan((90 - degrees) * RADIANS) * 0.85, Math.tan((89.25 - degrees) * RADIANS));
  const y = (top + height - bottom) / 2;
  return {
    width, height, x: (left + width - right) / 2, y, top: Math.max(0, y - horizon), distance, pitch,
    bearing: map.getBearing() * RADIANS, worldSize,
    worldX: (lng + 180) / 360 * worldSize,
    worldY: (0.5 - Math.log(Math.tan(Math.PI / 4 + lat * RADIANS / 2)) / (2 * Math.PI)) * worldSize,
  };
}

/** How large the ground is drawn at this screen row; 1 at the map centre. */
const groundScale = (view: GroundView, y: number) => 1 + (y - view.y) * Math.tan(view.pitch) / view.distance;

export function screenToLngLat(view: GroundView, x: number, y: number): { lng: number; lat: number } {
  const scale = groundScale(view, y);
  const right = (x - view.x) / scale, ahead = (view.y - y) / (scale * Math.cos(view.pitch));
  const sin = Math.sin(view.bearing), cos = Math.cos(view.bearing);
  const worldX = view.worldX + right * cos + ahead * sin, worldY = view.worldY + right * sin - ahead * cos;
  return {
    lng: worldX / view.worldSize * 360 - 180,
    lat: (2 * Math.atan(Math.exp((0.5 - worldY / view.worldSize) * 2 * Math.PI)) - Math.PI / 2) / RADIANS,
  };
}

/** The ground on screen. A plane keeps straight edges, so its corners bound it. */
export function viewBounds(view: GroundView): WindBounds {
  const corners = [[0, view.top], [view.width, view.top], [0, view.height], [view.width, view.height]]
    .map(([x, y]) => screenToLngLat(view, x, y));
  const lngs = corners.map(({ lng }) => lng), lats = corners.map(({ lat }) => lat);
  return { west: Math.min(...lngs), east: Math.max(...lngs), south: Math.min(...lats), north: Math.max(...lats) };
}

/** Pixels per second at the map centre. Real wind would not visibly move, so this only keeps the order. */
export const flowSpeed = (kmh: number) => 6 * kmh ** 0.8;

const CELL = 32;
/** Wind as seen on screen: x and y in pixels per second, speed in km/h, on a lattice every CELL pixels. */
export interface ScreenWind extends Lattice {
  x: Float32Array; y: Float32Array; speed: Float32Array;
  /** Part of the lattice with wind to show, 0..1. */
  share: number;
}
export interface ScreenSample { x: number; y: number; speed: number }

/** `skip` leaves places out: where it rains, the slant of the rain shows the wind instead. */
export function screenWind(view: GroundView, wind: GroundWind, skip?: (lng: number, lat: number) => boolean): ScreenWind {
  const cols = Math.ceil(view.width / CELL) + 1, rows = Math.ceil(view.height / CELL) + 1;
  const empty = () => new Float32Array(cols * rows).fill(NaN);
  const field = { cols, rows, x: empty(), y: empty(), speed: empty(), share: 0 };
  const sin = Math.sin(view.bearing), cos = Math.cos(view.bearing), slope = Math.tan(view.pitch) / view.distance;
  for (let i = 0; i < cols * rows; i++) {
    const x = i % cols * CELL, y = Math.floor(i / cols) * CELL;
    if (y < view.top) continue;
    const { lng, lat } = screenToLngLat(view, x, y);
    const found = windAt(wind, lng, lat);
    if (!found || skip?.(lng, lat)) continue;
    const speed = Math.hypot(found.u, found.v), pace = speed && flowSpeed(speed) / speed;
    const right = (found.u * cos - found.v * sin) * pace, ahead = (found.u * sin + found.v * cos) * pace;
    // The derivative of the projection: where a small step along the ground lands on screen.
    const scale = groundScale(view, y);
    field.x[i] = scale * (right - (x - view.x) * slope * Math.cos(view.pitch) * ahead);
    field.y[i] = -scale * scale * Math.cos(view.pitch) * ahead;
    field.speed[i] = speed;
    field.share += 1 / (cols * rows);
  }
  return field;
}

/** Screen wind at a pixel, or null above the horizon and where the wind is unknown. */
export function sampleScreen(field: ScreenWind, x: number, y: number): ScreenSample | null {
  const col = x / CELL, row = y / CELL;
  const speed = blend(field.speed, field, col, row);
  return Number.isNaN(speed) ? null : { speed, x: blend(field.x, field, col, row), y: blend(field.y, field, col, row) };
}

/** Each particle keeps its last TRAIL positions, so trails fade exactly without repainting old frames. */
export const TRAIL = 24;
const TICK = 0.09;
/** Seconds. A longer gap, such as a background tab, moves the particles by this much only. */
const MAX_STEP = 0.1;
const STRIDE = (TRAIL + 1) * 2;
/** Ribbons swing this far to either side of the wind, as a share of its speed, once every SWAY pixels or so. It averages out to the real direction. */
const BEND = 0.2, SWAY = 420;
/** km/h where the trail colour changes. */
const BANDS = [15, 40];

export interface WindParticles {
  count: number;
  /** x, y of the head, then of each older position. */
  path: Float32Array;
  /** Ticks left. At 0 the head stops and the trail runs out; at -TRAIL the particle starts again. */
  life: Int16Array;
  band: Uint8Array;
  /** Seconds since the last tick. */
  clock: number;
}

export function createWindParticles(count: number): WindParticles {
  return {
    count, path: new Float32Array(count * STRIDE), life: new Int16Array(count).fill(-TRAIL), band: new Uint8Array(count), clock: 0,
  };
}

export function stepWind(particles: WindParticles, field: ScreenWind, { width, height }: { width: number; height: number }, seconds: number, random: () => number = Math.random): void {
  const { path, life, band } = particles;
  const dt = Math.min(MAX_STEP, Math.max(0, seconds));
  particles.clock += dt;
  const ticks = Math.floor(particles.clock / TICK);
  particles.clock -= ticks * TICK;
  // A small dry corner gets its part of the ribbons, not all of them.
  const wanted = Math.ceil(particles.count * field.share);
  for (let i = 0; i < particles.count; i++) {
    const head = i * STRIDE;
    for (let tick = 0; tick < ticks; tick++) path.copyWithin(head + 2, head, head + STRIDE - 2);
    life[i] = Math.max(-TRAIL, life[i] - ticks);
    if (life[i] === -TRAIL) {
      if (i >= wanted) continue;
      const x = random() * width, y = random() * height;
      if (!sampleScreen(field, x, y)) continue;
      for (let j = 0; j < STRIDE; j += 2) { path[head + j] = x; path[head + j + 1] = y; }
      life[i] = TRAIL + Math.floor(random() * 40);
    }
    if (life[i] <= 0) continue;
    const x = path[head], y = path[head + 1];
    const wind = x >= 0 && y >= 0 && x <= width && y <= height ? sampleScreen(field, x, y) : null;
    if (!wind) { life[i] = 0; continue; }
    // The bend depends on the place only, so that neighbours curve together like one stream.
    const bend = BEND * Math.sin((x + 0.7 * y) / SWAY * 2 * Math.PI);
    path[head] = x + (wind.x - wind.y * bend) * dt;
    path[head + 1] = y + (wind.y + wind.x * bend) * dt;
    band[i] = wind.speed < BANDS[0] ? 0 : wind.speed < BANDS[1] ? 1 : 2;
  }
}

/** Opacity and share of the full width of a trail piece: a slim tip, the widest part just behind it, then a long taper to 0 at the end. */
export function trailShape(particles: WindParticles, piece: number): { alpha: number; width: number } {
  const rest = 1 - (piece + particles.clock / TICK) / TRAIL;
  return { alpha: rest ** 0.8, width: Math.min(1, 0.45 + piece * 0.2) * rest };
}

/** Calls back with piece number `piece` of every trail, newest first. A callback because it runs for every particle on every frame. */
export function eachTrail(particles: WindParticles, piece: number, visit: (x1: number, y1: number, x2: number, y2: number, band: number) => void): void {
  const { path, life, band } = particles;
  for (let i = 0; i < particles.count; i++) {
    const at = i * STRIDE + piece * 2;
    if (life[i] === -TRAIL || path[at] === path[at + 2] && path[at + 1] === path[at + 3]) continue;
    visit(path[at], path[at + 1], path[at + 2], path[at + 3], band[i]);
  }
}

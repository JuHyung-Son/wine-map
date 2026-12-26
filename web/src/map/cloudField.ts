import type { Basemap } from "./style";
import { flowSpeed } from "./windField";

/** Clouds per level of detail, puffs per cloud, and the most puffs ever drawn: two levels show while one fades into the next. */
export const CLOUDS = { on: { clouds: 56, puffs: 16 }, lite: { clouds: 24, puffs: 10 } };
export const maxPuffs = (level: keyof typeof CLOUDS) => 2 * CLOUDS[level].clouds * CLOUDS[level].puffs;

/** Side of the square that holds at most one cloud, in CSS pixels at the level's own zoom. */
const CELL = 250;
const LEVELS = [10, 16], FADE_FROM = 0.75;
/** Share of the squares with a cloud under a closed sky. The map below has to stay readable. */
const FULLEST = 0.62;
/** Clear skies have a few percent of cover too. */
const CLEAR = 0.1;

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (from: number, to: number, value: number) => {
  const share = clamp((value - from) / (to - from));
  return share * share * (3 - 2 * share);
};

/** How much of the clouds shows, 0..1: only in a tilted view, not on wide maps, and never on the cream Atlas paper. */
export function cloudOpacity(basemap: Basemap, pitch: number, zoom: number): number {
  return basemap === "atlas" ? 0 : smooth(25, 45, pitch) * smooth(9.5, 10.5, zoom);
}

/** The levels of detail to draw. Clouds keep their size on the ground within a level. */
export function cloudLevels(zoom: number): { level: number; weight: number }[] {
  const level = clamp(Math.floor(zoom), LEVELS[0], LEVELS[1]);
  const next = level < LEVELS[1] ? smooth(FADE_FROM, 1, zoom - level) : 0;
  return next > 0 ? [{ level, weight: 1 - next }, { level: level + 1, weight: next }] : [{ level, weight: 1 }];
}

/** Metres from the ground to the flat base of the clouds. Lower close up, or the camera would be above them. */
export const cloudBase = (level: number) => clamp(1000 * 2 ** (13 - level), 125, 2000);

/** Share of the squares that hold a cloud for a cover and a strength of rain, both 0..1. Rain never falls from a clear sky. */
export function cloudFill(cover: number, wet: number): number {
  const sky = Math.max(cover, wet > 0 ? 0.6 + 0.4 * wet : 0);
  return sky < CLEAR ? 0 : FULLEST * (0.1 + 0.9 * (sky - CLEAR) / (1 - CLEAR));
}

/**
 * Pixels per second at the map centre, x to the east and y to the south. Real clouds would hardly seem to move, so like
 * the streamlines this keeps the direction and the order of the speeds only.
 */
export function cloudDrift({ u, v }: { u: number; v: number }): { x: number; y: number } {
  const speed = Math.hypot(u, v), pace = speed && 0.2 * flowSpeed(speed) / speed;
  return { x: u * pace, y: -v * pace };
}

/** Where a shadow falls per metre of height, x to the east and y to the south, and how dark it is. Null without direct sun. */
export function cloudShadow(azimuth: number, elevation: number, cover: number): { x: number; y: number; strength: number } | null {
  if (elevation <= 0) return null;
  const bearing = azimuth * Math.PI / 180;
  // The shadow of a low sun would leave the map.
  const length = 1 / Math.tan(Math.max(elevation, 15) * Math.PI / 180);
  // Under a closed sky the light comes from everywhere.
  return { x: -Math.sin(bearing) * length, y: Math.cos(bearing) * length, strength: 0.62 * smooth(0, 10, elevation) * (1 - 0.35 * cover) };
}

export interface Cloud {
  /** Mercator units. */
  x: number; y: number; width: number;
  /** Metres above the ground. */
  base: number;
  /** 0..1. */
  alpha: number; wet: number;
  seed: number;
}

/** Repeatable random numbers. */
function randomFrom(seed: number): () => number {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
  };
}

/** How far from the middle clouds are drawn, in squares, so that a closed sky keeps to the cap. */
const reachOf = (cap: number) => Math.sqrt(cap / (Math.PI * FULLEST));
export const cloudReach = (level: number, cap: number) => reachOf(cap) * CELL / (512 * 2 ** level);

/**
 * The clouds of a level around a place in mercator units. Each square of a lattice that drifts over the ground always has
 * the same cloud, or none, so clouds stay where they are while the camera moves, and more cover only adds to them.
 */
export function cloudsAround(middle: { x: number; y: number }, level: number, cap: number, drift: { x: number; y: number },
  skyAt: (x: number, y: number) => { cover: number; wet: number }): Cloud[] {
  const cell = CELL / (512 * 2 ** level), reach = reachOf(cap);
  const atX = (middle.x - drift.x) / cell, atY = (middle.y - drift.y) / cell;
  const clouds: (Cloud & { away: number })[] = [];
  for (let row = Math.floor(atY - reach); row <= atY + reach; row++) {
    for (let col = Math.floor(atX - reach); col <= atX + reach; col++) {
      const seed = Math.imul(col, 73856093) ^ Math.imul(row, 19349663) ^ Math.imul(level, 83492791), random = randomFrom(seed);
      const rank = random(), ownX = col + 0.2 + 0.6 * random(), ownY = row + 0.2 + 0.6 * random(), away = Math.hypot(ownX - atX, ownY - atY);
      if (rank >= FULLEST || away >= reach) continue;
      const x = ownX * cell + drift.x, y = ownY * cell + drift.y, { cover, wet } = skyAt(x, y);
      const grown = smooth(0, 0.12, cloudFill(cover, wet) - rank);
      if (!grown) continue;
      clouds.push({
        x, y, wet, away, seed: seed ^ 0x5bd1e995, base: cloudBase(level) * (0.9 + 0.25 * random()),
        width: cell * (0.65 + 0.5 * random() + 0.2 * wet) * (0.5 + 0.5 * grown),
        alpha: grown * (1 - smooth(0.75, 1, away / reach)),
      });
    }
  }
  return clouds.sort((a, b) => a.away - b.away).slice(0, cap);
}

/** One soft ball of a cloud. Lengths are shares of the cloud's width, measured from the middle of its base. */
export interface Puff { x: number; y: number; z: number; radius: number }

/** A flat base with a heap that is highest in the middle. */
export function cloudPuffs(seed: number, count: number): Puff[] {
  const random = randomFrom(seed), turn = random() * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
  return Array.from({ length: count }, (_, i) => {
    const angle = i * 2.4 + random(), out = Math.sqrt((i + 0.5) / count), core = 1 - out;
    const along = 0.42 * out * Math.cos(angle), across = 0.25 * out * Math.sin(angle);
    const radius = 0.11 + 0.1 * core + 0.05 * random();
    return { x: along * cos - across * sin, y: along * sin + across * cos, z: radius * 0.6 + core * 0.26 * random(), radius };
  });
}

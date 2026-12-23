export interface FxEffect {
  /** Intensities, 0..1. */
  rain: number;
  snow: number;
  mist: number;
  cloud: number;
  /** km/h. */
  windSpeed: number;
  /** Degrees clockwise from geographic north that the air moves toward. */
  windToward: number;
}
export type FxLevel = "on" | "lite" | "off";

type Kind = "rain" | "snow" | "wind";
type Vector = { x: number; y: number };
export type FxCounts = Record<Kind, number>;
/** CSS pixels per second for a particle of depth 1. */
export type FxVelocity = Record<Kind | "mist", Vector>;
export interface FxSize { width: number; height: number }

/** Each pool holds u, v, depth per particle. u and v are 0..1 across the screen plus EDGE, so a resize needs no new particles. */
export interface FxParticles { pools: Record<Kind, Float32Array>; mistX: number; time: number }

export const FX_CAP = 500;
/** Seconds. A longer gap, such as a background tab, moves the particles by this much only. */
export const MAX_STEP = 0.1;
/** Particles leave and enter this far outside the screen, so a streak never pops at the edge. */
export const EDGE = 60;
const STRIDE = 3;
const WIND_VISIBLE = 20;
const WIND_MAX = 80;
const RADIANS = Math.PI / 180;

const unit = (value: number) => value > 0 ? Math.min(1, value) : 0;

export function createParticles(random: () => number = Math.random): FxParticles {
  const pool = () => Float32Array.from({ length: FX_CAP * STRIDE }, (_, i) =>
    i % STRIDE === 2 ? 0.55 + random() * 0.45 : random());
  return { pools: { rain: pool(), snow: pool(), wind: pool() }, mistX: 0, time: 0 };
}

export function fxCounts(effect: FxEffect, level: FxLevel): FxCounts {
  const cap = level === "off" ? 0 : level === "lite" ? FX_CAP / 3 : FX_CAP;
  // The lightest drizzle still needs enough drops to read as rain.
  const density = (value: number) => unit(value) && 0.12 + 0.88 * unit(value);
  const rain = density(effect.rain), snow = density(effect.snow);
  const share = cap / Math.max(1, rain + snow);
  const dryWind = !rain && !snow && effect.windSpeed > WIND_VISIBLE;
  return {
    rain: Math.floor(rain * share),
    snow: Math.floor(snow * share),
    wind: dryWind ? Math.floor(cap * (0.03 + 0.05 * unit((effect.windSpeed - WIND_VISIBLE) / 40))) : 0,
  };
}

/** Unit wind direction on screen, y down. Pitch shortens the part that runs toward the horizon. */
export function screenWind(windToward: number, bearing: number, pitch = 0): Vector {
  const angle = (windToward - bearing) * RADIANS;
  return { x: Math.sin(angle), y: -Math.cos(angle) * Math.cos(pitch * RADIANS) };
}

export function fxVelocity(effect: FxEffect, bearing: number, pitch: number): FxVelocity {
  const wind = screenWind(effect.windToward, bearing, pitch);
  const speed = Math.min(WIND_MAX, effect.windSpeed);
  const streak = 120 + speed * 4;
  return {
    rain: { x: wind.x * speed * 6, y: 950 },
    snow: { x: wind.x * speed * 1.5, y: 55 },
    wind: { x: wind.x * streak, y: wind.y * streak },
    mist: { x: 8 + wind.x * speed * 0.5, y: 0 },
  };
}

export function stepParticles(particles: FxParticles, counts: FxCounts, velocity: FxVelocity, size: FxSize, seconds: number): void {
  const dt = Math.min(MAX_STEP, Math.max(0, seconds));
  particles.time += dt;
  particles.mistX += velocity.mist.x * dt;
  for (const kind of ["rain", "snow", "wind"] as const) {
    const pool = particles.pools[kind];
    for (let i = 0; i < counts[kind] * STRIDE; i += STRIDE) {
      const depth = pool[i + 2];
      const sway = kind === "snow" ? Math.cos(particles.time * 0.9 + depth * 40) * 14 : 0;
      const u = pool[i] + (velocity[kind].x * depth + sway) * dt / (size.width + 2 * EDGE);
      const v = pool[i + 1] + velocity[kind].y * depth * dt / (size.height + 2 * EDGE);
      pool[i] = u - Math.floor(u);
      pool[i + 1] = v - Math.floor(v);
    }
  }
}

/** Calls back with screen CSS pixels. Takes a callback because it runs for every particle on every frame. */
export function eachParticle(particles: FxParticles, kind: Kind, count: number, size: FxSize, visit: (x: number, y: number, depth: number) => void): void {
  const pool = particles.pools[kind];
  for (let i = 0; i < count * STRIDE; i += STRIDE) {
    visit(pool[i] * (size.width + 2 * EDGE) - EDGE, pool[i + 1] * (size.height + 2 * EDGE) - EDGE, pool[i + 2]);
  }
}

/** Peak alpha of the layers stacked over the map. All of them together stay under 0.35 so labels remain readable. */
export function hazeAlpha(effect: FxEffect, pitch: number, night: boolean) {
  const mist = unit(effect.mist);
  return {
    cloud: unit(effect.cloud) * (night ? 0.15 : 0.1),
    top: mist * (0.08 + 0.07 * unit(pitch / 60)),
    bottom: mist * 0.06,
    puff: mist * 0.09,
  };
}

/**
 * Centres and radius of the drifting haze puffs. The spacing equals the radius, so with a linear
 * falloff the overlapping puffs never add up to more than the peak of one.
 */
export function mistPuffs(mistX: number, { width, height }: FxSize): { radius: number; xs: number[] } {
  const radius = Math.max(width, height) / 2;
  if (!radius) return { radius, xs: [] };
  const count = Math.ceil(width / radius) + 2;
  const period = count * radius;
  const offset = mistX - Math.floor(mistX / period) * period;
  return { radius, xs: Array.from({ length: count }, (_, i) => (offset + i * radius) % period - radius) };
}

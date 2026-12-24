import { rainAt, type RainField, type CellWeather } from "./regionRain";
import { screenToLngLat, windAt, type GroundView, type GroundWind } from "./windField";

/** Falling drops at full strength over a whole large screen. */
export const DROPS = { on: 2600, lite: 800 };
/** Screen area, in CSS pixels, that DROPS is meant for. Smaller screens get fewer. */
const FULL_AREA = 1_300_000;
/** Pixels between the places that are checked for rain. */
const SPOT = 24;
/** km/h. Rain falls at 4 to 9 m/s depending on the size of the drops, snow at about 1.2. */
const RAIN_FALL = [14.4, 32.4], SNOW_FALL = 4.3;
/** Horizontal over vertical speed approaches this. Real rain leans further, but would then look like the streamlines. */
const MAX_SLANT = 0.6;
/** Seconds. A longer gap, such as a background tab, moves the drops by this much only. */
export const MAX_STEP = 0.1;
/** Seconds that the ring of a drop, or a settled flake, stays on the ground. */
const LANDED = { rain: 0.6, snow: 0.6 };

/** Zoom range where the rain goes over from a layer that suits the screen to a space of its own, measured in metres. */
const CLOSE = [14.5, 16];
const EARTH = 2 * Math.PI * 6371008.8;
/** Metres. Real drops are millimetres wide and would never show, so they are enlarged, but by the same factor at every close zoom. */
const FALL_HEIGHT = 200;
/** Metres per second, slowest to fastest, for the same reason. */
const FALL_SPEED = [270, 400], SNOW_SPEED = 30;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** `close` goes from 0 on wide maps to 1 close up. `metre` is a metre at the map centre in CSS pixels. */
export interface Scale { close: number; metre: number }

export function rainScale({ worldSize, worldY }: Pick<GroundView, "worldSize" | "worldY">): Scale {
  const share = Math.min(1, Math.max(0, (Math.log2(worldSize / 512) - CLOSE[0]) / (CLOSE[1] - CLOSE[0])));
  return { close: share * share * (3 - 2 * share), metre: worldSize * Math.cosh(Math.PI * (1 - 2 * worldY / worldSize)) / EARTH };
}

/**
 * CSS pixels at the map centre of something that is `pixels` large on wide maps and `metres` large close up. The larger
 * one counts, with a smooth change from one to the other, so nothing ever shrinks on the way in.
 */
export const sized = ({ metre }: Scale, pixels: number, metres: number) => (pixels ** 8 + (metres * metre) ** 8) ** (1 / 8);

/** Where a drop lands, in mercator units: z is the height of the ground there, slope how much it rises per unit of x and y. */
export type Ground = (lng: number, lat: number) => { x: number; y: number; z: number; slope: [number, number] };

/** The raining part of the screen. `sums` are running totals of the strength, to draw places by weight. */
export interface RainSpots { view: GroundView; x: number[]; y: number[]; cell: CellWeather[]; strength: number[]; sums: number[]; share: number }

export function rainSpots(view: GroundView, field: RainField): RainSpots {
  const spots: RainSpots = { view, x: [], y: [], cell: [], strength: [], sums: [], share: 0 };
  if (!field.length) return spots;
  let checked = 0, sum = 0;
  // Close up, drops that land just outside the screen still fall through it in front of the camera.
  const beyond = Math.round(rainScale(view).close * 0.25 * view.height / SPOT) * SPOT;
  for (let y = SPOT / 2; y < view.height + beyond; y += SPOT) {
    for (let x = SPOT / 2 - beyond; x < view.width + beyond; x += SPOT) {
      checked++;
      if (y < view.top + SPOT) continue;
      const { lng, lat } = screenToLngLat(view, x, y);
      const rain = rainAt(field, lng, lat);
      if (!rain) continue;
      spots.x.push(x);
      spots.y.push(y);
      spots.cell.push(rain.cell);
      spots.strength.push(rain.strength);
      spots.sums.push(sum += rain.strength);
    }
  }
  spots.share = checked ? spots.x.length / checked : 0;
  return spots;
}

/** How many drops the scene shows. A region that is small on screen gets more per pixel, so it still reads as rain. */
export function dropCount({ sums, share, view }: RainSpots, level: keyof typeof DROPS): number {
  if (!sums.length) return 0;
  const mean = sums[sums.length - 1] / sums.length;
  return Math.ceil(DROPS[level] * Math.min(1, view.width * view.height / FULL_AREA) * mean ** mix(0.4, 1, share) * share ** 0.1);
}

export interface Drop {
  /** Landing point, and the way from there back up to where the fall began, in mercator units (y down, z up). */
  land: [number, number, number];
  sky: [number, number, number];
  /** Of the ground there, for the ripple to lie on. */
  slope: [number, number];
  /** Seconds since the fall began, and that it takes. */
  age: number;
  fall: number;
  strength: number;
  snow: boolean;
  /** 0..1 from fine to large. Large drops are rare, and longer, wider and faster than fine ones. */
  size: number;
  /** Length of the streak as a share of the whole fall. */
  streak: number;
}

/** A new drop over a raining place, chosen by strength. It falls along the wind and ends exactly on the ground. */
export function spawnDrop(spots: RainSpots, wind: GroundWind | undefined, ground: Ground, random: () => number = Math.random): Drop {
  const { view, sums } = spots;
  const at = random() * sums[sums.length - 1];
  let low = 0, high = sums.length - 1;
  while (low < high) {
    const middle = low + high >> 1;
    if (sums[middle] > at) high = middle;
    else low = middle + 1;
  }
  const { area, effect } = spots.cell[low], strength = spots.strength[low];
  const { lng, lat } = screenToLngLat(view, spots.x[low] + (random() - 0.5) * SPOT, spots.y[low] + (random() - 0.5) * SPOT);
  const snow = random() * (effect.rain + effect.snow) < effect.snow;

  // Real clouds would be far above the camera. On wide maps the fall is as high as fits on screen, and lower over a
  // region that is small there, so that its rain does not lean over the neighbours.
  const reach = 0.5 * (area[2] - area[0]) / 360 * view.worldSize;
  const scale = rainScale(view), height = Math.min(mix(0.45 * view.height, FALL_HEIGHT * scale.metre, scale.close), reach) * mix(0.55, 1, random());
  const toward = effect.windToward * Math.PI / 180;
  const { u, v } = (wind && windAt(wind, lng, lat)) ?? { u: effect.windSpeed * Math.sin(toward), v: effect.windSpeed * Math.cos(toward) };
  const speed = Math.hypot(u, v), falling = snow ? SNOW_FALL : mix(RAIN_FALL[0], RAIN_FALL[1], strength);
  const slant = speed && MAX_SLANT * Math.tanh(speed / falling / MAX_SLANT) / speed;
  const land = ground(lng, lat), up = height / view.worldSize, size = random() ** 1.8;
  const pace = mix(0.9, 1.25, size), metres = height / scale.metre;
  const wide = snow ? Math.max(2, height / 90) : Math.max(0.45, height / (mix(560, 900, strength) * pace));
  const near = metres / (snow ? SNOW_SPEED : mix(FALL_SPEED[0], FALL_SPEED[1], strength) * pace);
  return {
    land: [land.x, land.y, land.z],
    sky: [-u * slant * up, v * slant * up, up],
    slope: land.slope,
    age: 0,
    // Uneven, or drops that started together would land together for ever.
    fall: mix(wide, near, scale.close) * mix(0.8, 1.3, random()),
    strength, snow, size,
    streak: Math.min(0.45, sized(scale, mix(24, 60, strength), mix(22, 50, strength)) * mix(0.6, 1.7, size) / height),
  };
}

const landedFor = ({ snow }: Drop) => snow ? LANDED.snow : LANDED.rain;

/** 0..1 while falling, 1..2 on the ground, and 2 once the drop is over. */
export const dropPhase = (drop: Drop) =>
  drop.age < drop.fall ? drop.age / drop.fall : Math.min(2, 1 + (drop.age - drop.fall) / landedFor(drop));

/** Moves the drops and replaces those that are over. Surplus ones finish their fall first. */
export function stepDrops(drops: Drop[], spots: RainSpots, count: number, seconds: number, wind: GroundWind | undefined, ground: Ground,
  random: () => number = Math.random): Drop[] {
  const dt = Math.min(MAX_STEP, Math.max(0, seconds));
  for (const drop of drops) drop.age += dt;
  const next = drops.filter(drop => dropPhase(drop) < 2);
  // Drops that are new rather than replaced start anywhere in their life, not as one front.
  for (let fresh = count - drops.length; next.length < count; fresh--) {
    const drop = spawnDrop(spots, wind, ground, random);
    if (fresh > 0) drop.age = random() * (drop.fall + landedFor(drop));
    next.push(drop);
  }
  return next;
}

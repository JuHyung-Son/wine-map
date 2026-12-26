import { ORIGIN_CATALOG } from "../origins";
import { REGION_LIST } from "../regions";
import type { BBox } from "../tree";
import type { IsoDate } from "./sunlight";
import { weatherAt, weatherEffect, weatherURL, type FxEffect, type WeatherHours } from "./weather";
import type { WindBounds } from "./windField";

/** A part of a wine region that one weather request stands for. */
export interface RainCell {
  /** The whole region, which rain fades out toward the edge of. */
  area: BBox;
  /** This cell's share of it. */
  box: BBox;
  lat: number;
  lng: number;
}
/** A cell with its weather right now, wet or dry, cloudy or clear. */
export interface CellWeather extends RainCell { effect: FxEffect }
/**
 * The cells in view, or empty when all of them are dry. Dry ones count too: they keep a wet neighbour's rain off
 * their ground where the boxes overlap. Outside the cells nothing falls, whatever the real weather.
 */
export type RainField = CellWeather[];

/** Degrees. Wider regions, such as the Loire, get several cells. */
const CELL_SIZE = 2.5;
/** Half the side of the square around an origin that only has a point. */
const PLACE_REACH = 0.25;
/** Requests for one view, nearest to its centre first. */
export const MAX_CELLS = 20;

const inside = ([w, s, e, n]: BBox, lng: number, lat: number) => lng >= w && lng <= e && lat >= s && lat <= n;
/** Drops the boxes that enclose another one, such as a country-wide origin. */
const innermost = (boxes: BBox[]) => boxes.filter((a, i) => !boxes.some((b, j) => i !== j
  && inside(a, b[0], b[1]) && inside(a, b[2], b[3]) && !(j > i && b.every((side, k) => side === a[k]))));

function split(area: BBox): RainCell[] {
  const [w, s, e, n] = area;
  const cols = Math.ceil((e - w) / CELL_SIZE), rows = Math.ceil((n - s) / CELL_SIZE);
  const width = (e - w) / cols, height = (n - s) / rows;
  return Array.from({ length: cols * rows }, (_, i) => {
    const west = w + i % cols * width, south = s + Math.floor(i / cols) * height;
    return { area, box: [west, south, west + width, south + height], lng: west + width / 2, lat: south + height / 2 };
  });
}

/**
 * Every registered wine region as cells. A catch-all region spans a country, so its own origins take its place;
 * `others` are the boxes of those that are not in the catalogue (AVAs).
 */
export function rainCells(others: BBox[] = []): RainCell[] {
  const wide = new Set<string>(REGION_LIST.filter(r => r.catchAll).map(r => r.id));
  const origins = ORIGIN_CATALOG.origins.filter(o => wide.has(o.region_id)).flatMap((o): BBox[] => {
    if (o.boundary?.bbox) return [o.boundary.bbox];
    const [lng, lat] = o.place?.center ?? [];
    return lng === undefined || lat === undefined ? []
      : [[lng - PLACE_REACH, lat - PLACE_REACH, lng + PLACE_REACH, lat + PLACE_REACH]];
  });
  return [...REGION_LIST.filter(r => !r.catchAll).map(r => r.box), ...innermost(origins), ...innermost(others)].flatMap(split);
}

/** The cells on screen, nearest to the centre first. */
export function visibleCells(cells: RainCell[], view: WindBounds, center: { lng: number; lat: number }): RainCell[] {
  const away = (cell: RainCell) => {
    const [w, s, e, n] = cell.box;
    return Math.hypot(Math.max(w - center.lng, 0, center.lng - e), Math.max(s - center.lat, 0, center.lat - n));
  };
  return cells.filter(({ box: [w, s, e, n] }) => w <= view.east && e >= view.west && s <= view.north && n >= view.south)
    .map(cell => [away(cell), cell] as const).sort(([a], [b]) => a - b).slice(0, MAX_CELLS).map(([, cell]) => cell);
}

export const cellURL = (cell: RainCell, date: IsoDate) => weatherURL(cell.lat, cell.lng, date);

/** 0 at the centre of a box and 1 at its edge, with rounded corners. */
function distance([w, s, e, n]: BBox, lng: number, lat: number): number {
  const x = (2 * lng - w - e) / (e - w), y = (2 * lat - s - n) / (n - s);
  return (x ** 4 + y ** 4) ** 0.25;
}

/**
 * The cell a place belongs to. Boxes of neighbours overlap: the region with the closer centre has it, which leaves
 * Sauternes to Bordeaux although the wide box of the south-west reaches over it.
 */
function owner<T extends RainCell>(cells: T[], lng: number, lat: number): { cell: T; away: number } | null {
  let found: { cell: T; away: number } | null = null, closest = Infinity;
  for (const cell of cells) {
    if (!inside(cell.box, lng, lat)) continue;
    const { area: [w, s, e, n] } = cell, away = distance(cell.area, lng, lat);
    const reach = away * Math.sqrt((e - w) * (n - s));
    if (away >= 1 || reach >= closest) continue;
    closest = reach;
    found = { cell, away };
  }
  return found;
}

const DRY: FxEffect = { rain: 0, snow: 0, mist: 0, cloud: 0, windSpeed: 0, windToward: 0 };

/**
 * The weather of the cells at a UTC instant (ms). A cell without weather yet stays dry and clear. `here` is what the panel shows for the map
 * centre: it also counts for the cell there, so that the rain on screen never contradicts the number next to it.
 */
export function cellWeather(cells: RainCell[], hoursOf: (cell: RainCell) => WeatherHours | undefined, instant: number,
  here?: { lng: number; lat: number; effect: FxEffect }): CellWeather[] {
  const central = here && owner(cells, here.lng, here.lat)?.cell;
  return cells.map(cell => {
    if (here && cell === central) return { ...cell, effect: here.effect };
    const hours = hoursOf(cell), sample = hours && weatherAt(hours, instant);
    return { ...cell, effect: sample ? weatherEffect(sample) : DRY };
  });
}

/** The cells for the rain: all of them, or none when it is dry everywhere. */
export const rainOf = (cells: CellWeather[]): RainField => cells.some(({ effect }) => effect.rain + effect.snow > 0) ? cells : [];

export const rainField = (...args: Parameters<typeof cellWeather>): RainField => rainOf(cellWeather(...args));

const fadeOut = (away: number) => {
  const edge = Math.min(1, (1 - away) / 0.2);
  return edge * edge * (3 - 2 * edge);
};

/** Cloud cover and strength of rain or snow at a place, both 0..1. Like the rain, clouds keep to the wine regions. */
export function skyAt(cells: CellWeather[], lng: number, lat: number): { cover: number; wet: number } {
  const found = owner(cells, lng, lat);
  if (!found) return { cover: 0, wet: 0 };
  const { cloud, rain, snow } = found.cell.effect, share = fadeOut(found.away);
  return { cover: cloud * share, wet: Math.max(rain, snow) * share };
}

/** The rain or snow at a place, with `strength` 0..1 that fades out at the edge of the region, or null where it is dry. */
export function rainAt(field: RainField, lng: number, lat: number): { cell: CellWeather; strength: number } | null {
  const found = owner(field, lng, lat);
  if (!found) return null;
  const { cell, away } = found;
  const strength = Math.max(cell.effect.rain, cell.effect.snow) * fadeOut(away);
  return strength > 0.01 ? { cell, strength } : null;
}

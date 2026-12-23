import type { Feature, FeatureCollection } from "geojson";
import type { IsoDate } from "./sunlight";

/** IBTrACS intensities are comparable from the satellite era on. */
export const FIRST_CYCLONE_DATE = "1980-01-01";

/** One storm at six-hour steps. Wind is the one-minute mean in knots, null when unknown. */
export interface Cyclone {
  id: string;
  name: string;
  provisional: boolean;
  time: number[]; // UTC epoch seconds
  lat: number[];
  lon: number[];
  wind: (number | null)[];
}
/** `through` is the newest recorded point (UTC epoch seconds) of any storm, days behind the file date `updated`. */
export interface CycloneSeason { season: number; updated: string; through: number; storms: Cyclone[] }

/** Southern seasons run from July and carry the later year. */
export function cycloneSeason(date: IsoDate, lat: number): number {
  return Number(date.slice(0, 4)) + (lat < 0 && Number(date.slice(5, 7)) >= 7 ? 1 : 0);
}

export async function fetchCyclones(season: number, signal: AbortSignal): Promise<CycloneSeason> {
  const response = await fetch(`/api/cyclones?season=${season}`, { signal });
  if (!response.ok) throw new Error(`cyclones: ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data?.storms) || !Number.isFinite(data.through)) throw new Error("cyclones: body");
  return data;
}

// Saffir-Simpson bounds in knots, as IBTrACS applies them.
export const CATEGORIES = [
  { from: 0, color: "#5ebaff", label: "열대저압부", short: "TD" },
  { from: 34, color: "#27e0d2", label: "열대폭풍", short: "TS" },
  { from: 64, color: "#fff3a6", label: "1등급", short: "1" },
  { from: 83, color: "#ffdc5c", label: "2등급", short: "2" },
  { from: 96, color: "#ffb02e", label: "3등급", short: "3" },
  { from: 113, color: "#ff7a1f", label: "4등급", short: "4" },
  { from: 137, color: "#f0424a", label: "5등급", short: "5" },
] as const;
const UNKNOWN = { color: "#c9c9c9", label: "강도 미상" };

export function cycloneCategory(knots: number | null): { color: string; label: string } {
  return knots === null ? UNKNOWN : CATEGORIES.findLast(c => knots >= c.from) ?? UNKNOWN;
}

export const kilometresPerHour = (knots: number) => Math.round(knots * 1.852);

/** The longitude nearest to a reference, so tracks cross 180° without a line around the world. */
const near = (lon: number, reference: number) => lon + 360 * Math.round((reference - lon) / 360);

function unwrapped(storm: Cyclone): number[] {
  const lons: number[] = [];
  for (const lon of storm.lon) lons.push(near(lon, lons.at(-1) ?? lon));
  return lons;
}

/** The moment to show: the record trails real time by days, so later instants fall back to its last point. */
export function recordedInstant(data: CycloneSeason, instant: number): number {
  return Math.min(instant, data.through * 1000);
}

export interface CyclonePosition { storm: Cyclone; lat: number; lng: number; wind: number | null }

/** Where the storm was at a UTC instant (ms), or null before, after or inside a long gap. */
export function cycloneAt(storm: Cyclone, instant: number): CyclonePosition | null {
  const seconds = instant / 1000;
  const next = storm.time.findIndex(time => time >= seconds);
  if (next < 0) return null;
  if (storm.time[next] === seconds) return { storm, lat: storm.lat[next], lng: storm.lon[next], wind: storm.wind[next] };
  if (next === 0 || storm.time[next] - storm.time[next - 1] > 86_400) return null;
  const before = next - 1;
  const share = (seconds - storm.time[before]) / (storm.time[next] - storm.time[before]);
  const lon = storm.lon[before];
  return {
    storm,
    lat: storm.lat[before] + (storm.lat[next] - storm.lat[before]) * share,
    lng: lon + (near(storm.lon[next], lon) - lon) * share,
    wind: storm.wind[before],
  };
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const h = Math.sin((bLat - aLat) * rad / 2) ** 2
    + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin((bLng - aLng) * rad / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Approach { storm: Cyclone; time: number; km: number; wind: number | null }

/** Storms of the season that came within a radius, closest first, at their closest recorded point. */
export function closestApproaches(storms: Cyclone[], lat: number, lng: number, withinKm: number): Approach[] {
  return storms.map(storm => {
    const distances = storm.time.map((_, i) => distanceKm(lat, lng, storm.lat[i], storm.lon[i]));
    const i = distances.indexOf(Math.min(...distances));
    return { storm, time: storm.time[i] * 1000, km: distances[i], wind: storm.wind[i] };
  }).filter(approach => approach.km <= withinKm).sort((a, b) => a.km - b.km);
}

/** UNNAMED and names with a joined alias are shown as they are recorded. */
export function cycloneLabel(name: string): string {
  return name === "UNNAMED" ? "" : name;
}

/** The whole season: coloured segments, a dot per day and a dated name at each storm's peak. */
export function seasonFeatures(storms: Cyclone[]): FeatureCollection {
  const features: Feature[] = [];
  for (const storm of storms) {
    const lons = unwrapped(storm);
    const peak = storm.wind.reduce<number>((best, wind, i) => (wind ?? -1) > (storm.wind[best] ?? -1) ? i : best, 0);
    storm.time.forEach((time, i) => {
      const coordinates = [lons[i], storm.lat[i]];
      const { color } = cycloneCategory(storm.wind[i]);
      const date = new Date(time * 1000);
      if (i > 0) features.push({ type: "Feature", properties: { kind: "segment", id: storm.id, color },
        geometry: { type: "LineString", coordinates: [[lons[i - 1], storm.lat[i - 1]], coordinates] } });
      if (date.getUTCHours() === 0) features.push({ type: "Feature", properties: { kind: "day", id: storm.id, color },
        geometry: { type: "Point", coordinates } });
      if (i === peak) features.push({ type: "Feature",
        properties: { kind: "name", id: storm.id, label: `${cycloneLabel(storm.name)} ${date.getUTCMonth() + 1}/${date.getUTCDate()}`.trim() },
        geometry: { type: "Point", coordinates } });
    });
  }
  return { type: "FeatureCollection", features };
}

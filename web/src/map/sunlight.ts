import type { Locale } from "../locale";

export type SeasonDate = "0321" | "0621" | "0921" | "1221";
export const SEASON_DATES: SeasonDate[] = ["0321", "0621", "0921", "1221"];
export const SUN_MIN = 360, SUN_MAX = 1200, SUN_STEP = 10;

export interface SunlightState {
  on: boolean;
  date: SeasonDate;
  minutes: number; // Local solar time, not civil time.
}

export function defaultSunlight(lat: number): SunlightState {
  return { on: false, date: lat < 0 ? "1221" : "0621", minutes: 900 };
}

const DAY_OF_YEAR: Record<SeasonDate, number> = { "0321": 80, "0621": 172, "0921": 264, "1221": 355 };
const RAD = Math.PI / 180;

// Longitude is already accounted for by local solar time. Bearings run clockwise from north.
export function solarPosition(lat: number, _lng: number, date: SeasonDate, minutes: number) {
  const latitude = lat * RAD;
  const declination = 23.45 * RAD * Math.sin(2 * Math.PI * (284 + DAY_OF_YEAR[date]) / 365);
  const hourAngle = (minutes / 60 - 12) * 15 * RAD;
  const sinElevation = Math.sin(latitude) * Math.sin(declination)
    + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle);
  const bearing = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(latitude) - Math.tan(declination) * Math.cos(latitude),
  );
  return {
    azimuth: (bearing / RAD + 180) % 360,
    elevation: Math.asin(Math.max(-1, Math.min(1, sinElevation))) / RAD,
  };
}

const DIRECTIONS = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];

export function sunCompass(azimuth: number, bearing: number) {
  return {
    direction: DIRECTIONS[Math.round(azimuth / 45) % 8],
    screenAngle: (azimuth - bearing + 360) % 360,
  };
}

export function sunLightPosition(azimuth: number, elevation: number): [number, number, number] {
  // MapLibre adds 90° to the light's azimuth and measures its polar angle from the zenith.
  return [1.5, azimuth - 90, 90 - Math.max(0, elevation)];
}

export function hillshadeDirection(azimuth: number): number {
  return azimuth;
}

export function readSunlightParam(value: string | null): Pick<SunlightState, "date" | "minutes"> | null {
  const match = value?.match(/^(\d{4})-(\d{2})(\d{2})$/);
  if (!match) return null;
  const date = SEASON_DATES.find(d => d === match[1]);
  const minute = Number(match[3]);
  const minutes = Number(match[2]) * 60 + minute;
  if (!date || minute >= 60 || minutes < SUN_MIN || minutes > SUN_MAX || minutes % SUN_STEP !== 0) return null;
  return { date, minutes };
}

export function writeSunlightParam(s: SunlightState): string {
  return s.date + "-" + formatSunTime(s.minutes).replace(":", "");
}

export function formatSunTime(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

const dateFormats: Partial<Record<Locale, Intl.DateTimeFormat>> = {};

export function formatSeasonDate(date: SeasonDate, locale: Locale): string {
  const format = dateFormats[locale] ??= new Intl.DateTimeFormat(locale, {
    month: "short", day: "numeric", timeZone: "UTC",
  });
  return format.format(Date.UTC(2026, 0, DAY_OF_YEAR[date]));
}

export function formatSunlight(s: SunlightState, locale: Locale): string {
  return formatSeasonDate(s.date, locale) + " · " + formatSunTime(s.minutes);
}

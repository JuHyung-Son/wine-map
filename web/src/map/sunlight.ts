import type { Locale } from "../locale";
import type { FxLevel } from "./weatherParticles";

export type SeasonDate = "0321" | "0621" | "0921" | "1221";
export const SEASON_DATES: SeasonDate[] = ["0321", "0621", "0921", "1221"];
export const SUN_MIN = 0, SUN_MAX = 1380, SUN_STEP = 10;
export const FIRST_WEATHER_DATE = "1981-01-01";
export const FORECAST_DAYS = 9;

export type IsoDate = `${number}-${number}-${number}`;
/** A season preset has no year, so it has a sun position but no weather. */
export type SunDay = SeasonDate | IsoDate;
export const FX_LEVELS: FxLevel[] = ["on", "lite", "off"];

export interface SunlightState {
  on: boolean;
  date: SunDay | "live";
  minutes: number; // Local solar time, not civil time. Ignored while live.
  fx?: FxLevel; // Unset follows the device default.
  wind?: boolean; // Wind streamlines.
  cyclones?: boolean; // Tropical cyclone tracks.
}
/** The state with "live" replaced by the actual day and time. */
export type SunView = SunlightState & { date: SunDay };

export function defaultSunlight(lat: number): SunView {
  return { on: false, date: lat < 0 ? "1221" : "0621", minutes: 900 };
}

export function isSeasonDate(value: unknown): value is SeasonDate {
  return SEASON_DATES.some(date => date === value);
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < FIRST_WEATHER_DATE) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}

export function lastWeatherDate(today: IsoDate): IsoDate {
  return new Date(Date.parse(today) + FORECAST_DAYS * DAY).toISOString().slice(0, 10) as IsoDate;
}

const SEASON_DAY: Record<SeasonDate, number> = { "0321": 80, "0621": 172, "0921": 264, "1221": 355 };
const RAD = Math.PI / 180, MINUTE = 60_000, DAY = 86_400_000;

function utcDayOfYear(time: number): number {
  const date = new Date(time);
  return Math.floor((time - Date.UTC(date.getUTCFullYear(), 0, 1)) / DAY) + 1;
}

/** Apparent minus mean solar time in minutes, accurate to about a minute. */
export function equationOfTime(time: number): number {
  const b = 2 * Math.PI * (utcDayOfYear(time) - 81) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

// Four minutes per degree east, whatever the civil time zone.
const solarOffset = (time: number, lng: number) => (lng * 4 + equationOfTime(time)) * MINUTE;

export function solarClock(time: number, lng: number): { date: IsoDate; minutes: number } {
  const solar = new Date(time + solarOffset(time, lng));
  return {
    date: solar.toISOString().slice(0, 10) as IsoDate,
    minutes: solar.getUTCHours() * 60 + solar.getUTCMinutes(),
  };
}

/** UTC epoch milliseconds of a local solar date and time. */
export function solarInstant(date: IsoDate, minutes: number, lng: number): number {
  const solar = Date.parse(date + "T00:00:00Z") + minutes * MINUTE;
  return solar - solarOffset(solar - lng * 4 * MINUTE, lng);
}

export function resolveSun(state: SunlightState, lng: number, now: number): SunView {
  const { date } = state;
  return date === "live" ? { ...state, ...solarClock(now, lng) } : { ...state, date };
}

// Longitude is already accounted for by local solar time. Bearings run clockwise from north.
export function solarPosition(lat: number, _lng: number, date: SunDay, minutes: number) {
  const day = isSeasonDate(date) ? SEASON_DAY[date] : utcDayOfYear(Date.parse(date));
  const latitude = lat * RAD;
  const declination = 23.45 * RAD * Math.sin(2 * Math.PI * (284 + day) / 365);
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
  if (value === "live") return { date: "live", minutes: 720 };
  const match = value?.match(/^(\d{4}|\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})$/);
  if (!match) return null;
  const [, date, hour, minute] = match;
  if (!isSeasonDate(date) && !isIsoDate(date) || +hour > 23 || +minute > 59) return null;
  return { date, minutes: +hour * 60 + +minute };
}

export function writeSunlightParam(s: SunlightState): string {
  return s.date === "live" ? "live" : s.date + "-" + formatSunTime(s.minutes).replace(":", "");
}

/** The switched-on extras, e.g. "wind.cyclones.lite". Empty for the defaults. */
export function writeSkyParam({ wind, cyclones, fx }: SunlightState): string {
  return [wind && "wind", cyclones && "cyclones", fx].filter(Boolean).join(".");
}

export function readSkyParam(value: string | null): Pick<SunlightState, "wind" | "cyclones" | "fx"> {
  const parts = value?.split(".") ?? [];
  const fx = FX_LEVELS.find(level => parts.includes(level));
  return {
    ...(parts.includes("wind") ? { wind: true } : {}), ...(parts.includes("cyclones") ? { cyclones: true } : {}), ...(fx ? { fx } : {}),
  };
}

export function formatSunTime(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

const dateFormats: Partial<Record<Locale, Intl.DateTimeFormat>> = {};

export function formatSeasonDate(date: SeasonDate, locale: Locale): string {
  const format = dateFormats[locale] ??= new Intl.DateTimeFormat(locale, {
    month: "short", day: "numeric", timeZone: "UTC",
  });
  return format.format(Date.UTC(2026, 0, SEASON_DAY[date]));
}

export function formatSunlight(s: SunView, locale: Locale): string {
  return (isSeasonDate(s.date) ? formatSeasonDate(s.date, locale) : s.date) + " · " + formatSunTime(s.minutes);
}

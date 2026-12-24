import type { IsoDate } from "./sunlight";

const VALUES = ["temperature", "precipitation", "snowfall", "wind_speed", "wind_direction",
  "cloud_cover", "humidity", "weather_code"] as const;
type WeatherValue = typeof VALUES[number];

/** "daily" is a single entry: the day's means, and its totals of rain and snow. */
type Resolution = "hourly" | "daily";
type Source = "nasa" | "met";
/** /api/weather: the chosen day and its neighbours, or a daily entry. Units: °C, mm, cm, km/h, degrees, %. */
export interface WeatherHours extends Record<WeatherValue, (number | null)[]> {
  resolution: Resolution;
  timezone: string;
  time: number[]; // UTC epoch seconds
  source: (Source | null)[]; // null where nobody has data yet
}
export interface WeatherSample extends Record<WeatherValue, number | null> {
  resolution: Resolution;
  source: Source | null;
}

/** Weather hardly changes within 10 km, so nearby views share one request. */
export function weatherURL(lat: number, lng: number, date: IsoDate): string {
  const cell = (n: number) => (Math.round(n * 10) / 10 || 0).toFixed(1);
  return `/api/weather?lat=${cell(lat)}&lon=${cell(lng)}&date=${date}`;
}

export async function fetchWeather(url: string, signal: AbortSignal): Promise<WeatherHours> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`weather: ${response.status}`);
  const data = await response.json();
  const hours = data?.time?.length;
  if (!hours || data.resolution !== "hourly" && !(data.resolution === "daily" && hours === 1)
    || [...VALUES, "source"].some(key => data[key]?.length !== hours)) throw new Error("weather: body");
  return data;
}

function entry(hours: WeatherHours, i: number): WeatherSample {
  const values = Object.fromEntries(VALUES.map(key => [key, hours[key][i]])) as Record<WeatherValue, number | null>;
  return { ...values, resolution: hours.resolution, source: hours.source[i] };
}

/** Conditions at a UTC instant (ms), or null outside the loaded hours. A daily entry stands for its whole day. */
export function weatherAt(hours: WeatherHours, instant: number): WeatherSample | null {
  if (hours.resolution === "daily") return entry(hours, 0);
  const seconds = instant / 1000;
  const next = hours.time.findIndex(time => time >= seconds);
  if (next < 0 || next === 0 && hours.time[0] !== seconds) return null;
  const nearest = next > 0 && seconds - hours.time[next - 1] < hours.time[next] - seconds ? next - 1 : next;
  const sample = entry(hours, nearest);
  // These are sums over the hour before each timestamp.
  sample.precipitation = hours.precipitation[next];
  sample.snowfall = hours.snowfall[next];
  // Codes from 51 describe that hour's precipitation; lower ones describe the sky at the timestamp.
  const wet = (code: number | null) => (code ?? 0) >= 51;
  if (wet(hours.weather_code[next]) || wet(sample.weather_code)) sample.weather_code = hours.weather_code[next];
  return sample;
}

/** Intensities to draw, 0..1. */
export interface FxEffect {
  rain: number;
  snow: number;
  mist: number;
  cloud: number;
  /** km/h. */
  windSpeed: number;
  /** Degrees clockwise from geographic north that the air moves toward. */
  windToward: number;
}

/** What a sample looks like. An unknown value draws nothing. */
export function weatherEffect(w: WeatherSample): FxEffect {
  const hours = w.resolution === "daily" ? 24 : 1;
  const snowfall = (w.snowfall ?? 0) / hours;
  // Precipitation includes snow; 7 cm of snow is about 10 mm of water.
  const rain = Math.max(0, (w.precipitation ?? 0) / hours - snowfall / 0.7);
  // 0.1 mm/h stays a faint drizzle; the root keeps moderate rain apart from heavy rain.
  const strength = (amount: number, heavy: number) => amount < 0.05 ? 0 : Math.min(1, 0.05 + 0.95 * Math.sqrt(amount / heavy));
  return {
    rain: strength(rain, 8),
    snow: strength(snowfall, 3),
    mist: w.weather_code === 45 || w.weather_code === 48 ? 0.8 : 0,
    cloud: (w.cloud_cover ?? 0) / 100,
    windSpeed: w.wind_direction === null ? 0 : w.wind_speed ?? 0,
    windToward: ((w.wind_direction ?? 0) + 180) % 360,
  };
}

/** Peak alpha of the haze stacked over the map. All of it together stays under 0.35 so labels remain readable. */
export function hazeAlpha({ mist, cloud }: Pick<FxEffect, "mist" | "cloud">, pitch: number, night: boolean) {
  return {
    cloud: cloud * (night ? 0.15 : 0.1),
    top: mist * (0.08 + 0.07 * Math.min(1, pitch / 60)),
    bottom: mist * 0.06,
    puff: mist * 0.09,
  };
}

const CONDITIONS: [codes: number[], icon: string, label: string][] = [
  [[0], "☀️", "맑음"], [[1, 2], "🌤️", "구름 조금"], [[3], "☁️", "흐림"], [[45, 48], "🌫️", "안개"],
  [[51, 53, 55, 56, 57], "🌦️", "이슬비"], [[61, 63, 65, 66, 67, 80, 81, 82], "🌧️", "비"],
  [[71, 73, 75, 77, 85, 86], "🌨️", "눈"], [[95, 96, 97, 99], "⛈️", "뇌우"],
];

export function weatherCondition(code: number | null): { icon: string; label: string } | null {
  const found = CONDITIONS.find(([codes]) => codes.includes(code ?? -1));
  return found ? { icon: found[1], label: found[2] } : null;
}

type Box = [west: number, south: number, east: number, north: number];
interface VintageEvent { label: string; date: IsoDate; minutes: number; area: Box }
const EVENTS: VintageEvent[] = [
  // https://worldweatherattribution.org/human-caused-climate-change-increased-the-likelihood-of-early-growing-period-frost-in-france
  { label: "2021 서리", date: "2021-04-08", minutes: 360, area: [-5, 42, 8.5, 51.5] },
  // https://www.vie-publique.fr/eclairage/303797-chronologie-des-canicules-en-france-depuis-2003
  { label: "2003 폭염", date: "2003-08-12", minutes: 900, area: [-10, 36, 17, 55] },
];

/** Notable days where the map is: events only inside the area they hit, plus the latest harvest season. */
export function vintagePresets(lat: number, lng: number, today: IsoDate): Omit<VintageEvent, "area">[] {
  const events = EVENTS.filter(({ area: [w, s, e, n] }) => lng >= w && lng <= e && lat >= s && lat <= n);
  const season = lat < 0 ? "-03-15" : "-09-20";
  const year = Number(today.slice(0, 4)) - (today.slice(4) < season ? 1 : 0);
  return [...events.map(({ label, date, minutes }) => ({ label, date, minutes })),
    { label: `${year} 수확기`, date: `${year}${season}` as IsoDate, minutes: 720 }];
}

import { expect, it } from "vitest";
import { solarInstant, type IsoDate } from "../map/sunlight";
import { weatherURL, type WeatherHours } from "../map/weather";
import { currentWeather } from "./useWeather";

const LAT = 47, LNG = 4.8;
/** What the server answers for a date: hours known up to an instant, or one mean for a day before 2001-01-02. */
function answer(date: IsoDate, knownUntil = Infinity, lng = LNG) {
  const daily = date < "2001-01-02", start = Date.parse(date) / 1000;
  const time = daily ? [start] : Array.from({ length: 72 }, (_, i) => start - 86_400 + i * 3600);
  const known = time.map(t => t * 1000 <= knownUntil);
  const each = (value: number) => known.map(k => k ? value : null);
  const hours: WeatherHours = {
    resolution: daily ? "daily" : "hourly", timezone: "Europe/Paris", time, source: known.map(k => k ? "nasa" : null),
    temperature: each(20), precipitation: each(0), snowfall: each(0), wind_speed: each(5), wind_direction: each(90),
    cloud_cover: each(10), humidity: each(50), weather_code: each(0),
  };
  return { url: weatherURL(LAT, lng, date), lat: LAT, lng, hours };
}
const show = (loaded: Parameters<typeof currentWeather>[0], date: IsoDate, minutes = 720, lng = LNG) =>
  currentWeather(loaded, weatherURL(LAT, lng, date), { on: true, date, minutes }, LAT, lng);

it("tells a moment nobody has data for from a failure", () => {
  const noon = solarInstant("2026-12-20", 720, LNG);
  const loaded = answer("2026-12-20", noon);
  expect(show(loaded, "2026-12-20", 660).status).toBe("ready");
  expect(show(loaded, "2026-12-20", 900)).toEqual({ status: "missing", instant: solarInstant("2026-12-20", 900, LNG) });
  expect(show({ ...loaded, hours: null }, "2026-12-20").status).toBe("error");
  // The neighbouring day's answer cannot say that this day has none.
  expect(show(loaded, "2026-12-21").status).toBe("loading");
});

it("shows a daily entry as its date, whatever the clock says", () => {
  for (const minutes of [0, 720, 1380]) {
    expect(show(answer("1985-07-14"), "1985-07-14", minutes)).toMatchObject({
      status: "ready", instant: Date.parse("1985-07-14"), sample: { resolution: "daily" },
    });
  }
});

it("never shows one day's weather as another's while that day loads", () => {
  expect(show(answer("1985-07-14"), "1985-07-15").status).toBe("loading");
  expect(show(answer("1985-07-14"), "2003-08-12").status).toBe("loading");
  expect(show(answer("2003-08-12"), "1985-07-14").status).toBe("loading");
  expect(show(answer("2003-08-12"), "2026-12-20").status).toBe("loading");
});

it("lets a neighbouring cell stand in for the same moment only nearby", () => {
  expect(show(answer("2003-08-12"), "2003-08-12", 720, 5.3).status).toBe("ready");
  expect(show(answer("1985-07-14"), "1985-07-14", 720, 5.3).status).toBe("ready");
  expect(show(answer("2003-08-12"), "2003-08-12", 720, 9).status).toBe("loading");
});

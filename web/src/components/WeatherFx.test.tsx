import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WeatherHaze } from "./WeatherFx";

const effect = { rain: 1, snow: 0, mist: 0, cloud: 1, windSpeed: 0, windToward: 0 };

it("veils the map without taking part in it, and drifts only in mist", () => {
  const clear = renderToStaticMarkup(<WeatherHaze basemap="satellite" effect={effect} pitch={60} night={false} />);
  expect(clear).toContain('class="weather-haze" aria-hidden="true"');
  expect(clear.match(/<div/g)).toHaveLength(1);
  expect(renderToStaticMarkup(<WeatherHaze basemap="satellite" effect={{ ...effect, mist: 0.8 }} pitch={60} night />).match(/<div/g)).toHaveLength(2);
});

it("leaves Atlas unveiled", () => {
  expect(renderToStaticMarkup(<WeatherHaze basemap="atlas" effect={{ ...effect, mist: 0.8 }} pitch={60} night />)).toBe("");
});

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { FxEffect } from "../map/weatherParticles";
import { mountWeatherFx, WeatherFx } from "./WeatherFx";

const calm: FxEffect = { rain: 0, snow: 0, mist: 0, cloud: 0, windSpeed: 0, windToward: 0 };
const rain = { ...calm, rain: 1 };
const props = (effect: FxEffect, extra: object = {}) =>
  ({ effect, level: "on" as "on" | "lite", bearing: 0, pitch: 0, night: false, ...extra });

afterEach(() => vi.unstubAllGlobals());

/** A browser that runs frames on demand and keeps what the last paint drew. */
function browser({ reduced = false, context = true } = {}) {
  let frames = new Map<number, (now: number) => void>();
  let id = 0;
  let observed = 0;
  let resize = () => {};
  const paint = { count: 0, streaks: [] as [number, number][], fills: 0 };
  const listeners = () => new Set<() => void>();
  const visibility = listeners(), motionChange = listeners();
  const target = (set: Set<() => void>) => ({
    addEventListener: (_: string, run: () => void) => set.add(run),
    removeEventListener: (_: string, run: () => void) => set.delete(run),
  });
  const motion = { matches: reduced, ...target(motionChange) };
  const doc = { hidden: false, ...target(visibility) };
  const gradient = { addColorStop() {} };
  const ctx = {
    setTransform() {}, beginPath() {}, stroke() {}, fill() {}, lineTo() {}, arc() {},
    clearRect() { paint.count++; paint.streaks = []; paint.fills = 0; },
    fillRect() { paint.fills++; },
    moveTo(x: number, y: number) { paint.streaks.push([x, y]); },
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
  };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { matchMedia: () => motion, devicePixelRatio: 3 });
  vi.stubGlobal("requestAnimationFrame", (run: (now: number) => void) => { frames.set(++id, run); return id; });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => frames.delete(handle));
  vi.stubGlobal("ResizeObserver", class {
    constructor(run: () => void) { resize = run; }
    observe() { observed++; }
    disconnect() { observed--; }
  });
  const canvas = { clientWidth: 800, clientHeight: 600, width: 300, height: 150, getContext: () => context ? ctx : null };
  return {
    canvas, paint,
    fx: mountWeatherFx(canvas as unknown as HTMLCanvasElement),
    frame(now: number) { const due = frames; frames = new Map(); for (const run of due.values()) run(now); },
    pending: () => frames.size,
    held: () => observed + visibility.size + motionChange.size + frames.size,
    hide(hidden: boolean) { doc.hidden = hidden; for (const run of visibility) run(); },
    reduce(matches: boolean) { motion.matches = matches; for (const run of motionChange) run(); },
    resize(width: number, height: number) { Object.assign(canvas, { clientWidth: width, clientHeight: height }); resize(); },
  };
}

it("renders one decorative canvas", () => {
  const html = renderToStaticMarkup(<WeatherFx {...props(rain)} />);
  expect(html).toBe('<canvas class="weather-fx" aria-hidden="true"></canvas>');
});

it("animates rain, and paints calm weather once until something changes", () => {
  const b = browser();
  b.fx.update(props({ ...calm, cloud: 1 }));
  expect(b.pending()).toBe(0);
  expect(b.paint.fills).toBe(1);
  const painted = b.paint.count;
  b.resize(400, 300);
  expect(b.paint.count).toBe(painted + 1);
  expect(b.pending()).toBe(0);

  b.fx.update(props(rain));
  b.frame(0);
  b.frame(16);
  expect(b.paint.streaks).toHaveLength(500);
  expect(b.pending()).toBe(1);

  b.fx.update(props(calm));
  expect(b.pending()).toBe(0);
  expect(b.paint.streaks).toHaveLength(0);
});

it("keeps the drops in place when the map turns or resizes", () => {
  const b = browser();
  b.fx.update(props(rain));
  b.frame(0);
  const before = b.paint.streaks;
  b.fx.update(props({ ...rain }, { bearing: 40, pitch: 60 }));
  expect(b.pending()).toBe(1);
  b.frame(0);
  expect(b.paint.streaks).toEqual(before);
  b.resize(1600, 600);
  expect(b.paint.streaks.map(([, y]) => y)).toEqual(before.map(([, y]) => y));
});

it("caps lite at about 30 frames a second and one device pixel", () => {
  const paints = (level: "on" | "lite") => {
    const b = browser();
    b.fx.update(props(rain, { level }));
    const start = b.paint.count;
    for (let i = 0; i < 60; i++) b.frame(i * 1000 / 60);
    return { frames: b.paint.count - start, width: b.canvas.width };
  };
  expect(paints("on")).toEqual({ frames: 60, width: 1200 });
  expect(paints("lite")).toEqual({ frames: 30, width: 800 });
});

it("pauses in a hidden tab and resumes without a jump", () => {
  const b = browser();
  b.fx.update(props(rain));
  b.frame(0);
  b.frame(16);
  const before = b.paint.streaks;
  b.hide(true);
  expect(b.pending()).toBe(0);
  b.fx.update(props(rain, { bearing: 10 }));
  expect(b.pending()).toBe(0);
  b.hide(false);
  b.frame(600_000);
  expect(b.paint.streaks).toEqual(before);
  b.frame(600_016);
  expect(b.paint.streaks).not.toEqual(before);
});

it("shows only the still haze under reduced motion and follows the setting", () => {
  const b = browser({ reduced: true });
  b.fx.update(props({ ...rain, mist: 1, cloud: 1 }));
  expect(b.pending()).toBe(0);
  expect(b.paint.streaks).toHaveLength(0);
  expect(b.paint.fills).toBeGreaterThan(1);
  b.reduce(false);
  b.frame(0);
  expect(b.paint.streaks).toHaveLength(500);
  b.reduce(true);
  expect(b.pending()).toBe(0);
  expect(b.paint.streaks).toHaveLength(0);
});

it("lets go of every listener and frame on unmount", () => {
  const b = browser();
  b.fx.update(props(rain));
  expect(b.held()).toBe(4);
  b.fx.destroy();
  expect(b.held()).toBe(0);
});

it("does nothing without a 2D context", () => {
  const b = browser({ context: false });
  b.fx.update(props(rain));
  b.fx.destroy();
  expect(b.held()).toBe(0);
  expect(b.paint.count).toBe(0);
});

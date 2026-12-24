import type { Map as MLMap } from "maplibre-gl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { rainCells, type RainField } from "../map/regionRain";
import { windAt, type GroundWind } from "../map/windField";
import { mountWindFlow, WindFlow, type WindMap, type WindStatus } from "./WindFlow";

const NOON = Date.UTC(2026, 8, 20, 12), HOUR = 3_600_000;

const RAIN: RainField = rainCells().filter(({ box: [w, s, e, n] }) => w < 4.62 && e > 4.62 && s < 46.62 && n > 46.62)
  .map(cell => ({ ...cell, effect: { rain: 0.5, snow: 0, mist: 0, cloud: 1, windSpeed: 20, windToward: 90 } }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** A browser and a map that run on demand and keep what the last paint drew. */
function browser({ reduced = false, context = true, from = 270 } = {}) {
  let frames = new Map<number, (now: number) => void>();
  let id = 0;
  let observed = 0;
  let resize = () => {};
  const paint = { count: 0, lines: [] as [x1: number, y1: number, x2: number, y2: number][] };
  const listeners = () => new Set<() => void>();
  const visibility = listeners(), motionChange = listeners();
  const target = (set: Set<() => void>) => ({
    addEventListener: (_: string, run: () => void) => set.add(run),
    removeEventListener: (_: string, run: () => void) => set.delete(run),
  });
  const motion = { matches: reduced, ...target(motionChange) };
  const doc = { hidden: false, ...target(visibility) };
  let at = [0, 0];
  const ctx = {
    setTransform() {}, beginPath() {}, stroke() {},
    clearRect() { paint.count++; paint.lines = []; },
    moveTo(x: number, y: number) { at = [x, y]; },
    lineTo(x: number, y: number) { paint.lines.push([at[0], at[1], x, y]); at = [x, y]; },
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

  const server = { fail: false, knownUntil: Infinity, urls: [] as string[], signals: [] as AbortSignal[] };
  vi.stubGlobal("fetch", async (url: string, { signal }: { signal: AbortSignal }) => {
    server.urls.push(url);
    server.signals.push(signal);
    // Slow enough for a pan to overtake it.
    await new Promise((resolve, reject) => {
      setTimeout(resolve, 200);
      signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
    const query = new URL(url, "http://x").searchParams;
    const start = Date.parse(query.get("date")!) / 1000;
    const points = Number(query.get("cols")) * Number(query.get("rows"));
    const each = (value: number) => Array.from({ length: points }, () =>
      Array.from({ length: 24 }, (_, hour) => (start + hour * 3600) * 1000 <= server.knownUntil ? value : null));
    const body = { time: Array.from({ length: 24 }, (_, hour) => start + hour * 3600), speed: each(20), direction: each(from) };
    return { ok: !server.fail, status: server.fail ? 502 : 200, json: async () => body };
  });

  const camera = { lng: 4.62, lat: 46.62, zoom: 11, pitch: 0, bearing: 0 };
  const events = new Map<string, Set<() => void>>();
  const map = {
    getCenter: () => camera, getZoom: () => camera.zoom, getPitch: () => camera.pitch, getBearing: () => camera.bearing,
    getPadding: () => ({}), getVerticalFieldOfView: () => 36.87, isMoving: () => false,
    on: (type: string, run: () => void) => { events.set(type, (events.get(type) ?? new Set()).add(run)); },
    off: (type: string, run: () => void) => { events.get(type)?.delete(run); },
  };
  const fire = (type: string) => { for (const run of [...events.get(type) ?? []]) run(); };
  const canvas = { clientWidth: 800, clientHeight: 600, width: 300, height: 150, getContext: () => context ? ctx : null };
  const statuses: WindStatus[] = [];
  const wind: { current: GroundWind | undefined } = { current: undefined };
  let clock = 0;
  return {
    canvas, paint, server, statuses, fire, wind,
    flow: mountWindFlow(canvas as unknown as HTMLCanvasElement, map as unknown as WindMap, status => statuses.push(status), wind),
    frame(ms = 1000 / 60) { clock += ms; const due = frames; frames = new Map(); for (const run of due.values()) run(clock); },
    pending: () => frames.size,
    held: () => observed + visibility.size + motionChange.size + frames.size + vi.getTimerCount()
      + [...events.values()].reduce((sum, set) => sum + set.size, 0),
    hide(hidden: boolean) { doc.hidden = hidden; for (const run of visibility) run(); },
    reduce(matches: boolean) { motion.matches = matches; for (const run of motionChange) run(); },
    resize(width: number, height: number) { Object.assign(canvas, { clientWidth: width, clientHeight: height }); resize(); },
    move(to: Partial<typeof camera>) { fire("movestart"); Object.assign(camera, to); fire("moveend"); },
  };
}

async function flowing(options?: Parameters<typeof browser>[0], camera?: object) {
  const b = browser(options);
  if (camera) b.move(camera);
  b.flow.update(NOON, "on");
  await vi.advanceTimersByTimeAsync(600);
  expect(b.statuses).toEqual(["loading", "ready"]);
  return b;
}
const run = (b: ReturnType<typeof browser>, frames: number) => { for (let i = 0; i < frames; i++) b.frame(); };

it("renders one decorative canvas", () => {
  const html = renderToStaticMarkup(<WindFlow map={{} as MLMap} instant={NOON} level="on" rain={[]} wind={{ current: undefined }} onStatus={() => {}} />);
  expect(html).toBe('<canvas class="wind-flow" aria-hidden="true"></canvas>');
});

it("asks once after the debounce and then draws trails along a west wind", async () => {
  const b = browser();
  b.flow.update(NOON, "on");
  await vi.advanceTimersByTimeAsync(390);
  expect(b.server.urls).toEqual([]);
  await vi.advanceTimersByTimeAsync(210);
  expect(b.server.urls).toEqual(["/api/wind?west=4.25&south=46.5&step=0.25&cols=4&rows=2&date=2026-09-20"]);
  run(b, 30);
  expect(b.paint.lines.length).toBeGreaterThan(100);
  // Lines run from the newer end to the older one.
  for (const [x1, y1, x2, y2] of b.paint.lines) { expect(x1).toBeGreaterThan(x2); expect(Math.abs(y1 - y2)).toBeLessThan(0.21 * (x1 - x2) + 0.01); }
});

it("turns with the map: the same wind goes up the screen when east is up", async () => {
  const b = await flowing({}, { bearing: 90 });
  run(b, 30);
  expect(b.paint.lines.length).toBeGreaterThan(100);
  for (const [x1, y1, x2, y2] of b.paint.lines) { expect(y1).toBeLessThan(y2); expect(Math.abs(x1 - x2)).toBeLessThan(0.21 * (y2 - y1) + 0.01); }
});

it("clears during a camera move and resumes without a request after a small pan", async () => {
  const b = await flowing();
  run(b, 30);
  b.fire("movestart");
  expect(b.paint.lines).toEqual([]);
  expect(b.pending()).toBe(0);
  b.flow.update(NOON + 60_000, "on");
  expect(b.pending()).toBe(0);
  b.move({ lng: 4.63 });
  run(b, 30);
  expect(b.paint.lines.length).toBeGreaterThan(100);
  await vi.advanceTimersByTimeAsync(5000);
  expect(b.server.urls).toHaveLength(1);
  expect(b.statuses).toEqual(["loading", "ready"]);
});

it("plays through the day on one request, and over midnight on one more", async () => {
  const b = await flowing();
  for (let lap = 0; lap < 3; lap++) {
    for (let hour = 0; hour < 24; hour += 0.25) {
      b.flow.update(NOON + hour * HOUR, "on");
      await vi.advanceTimersByTimeAsync(80);
    }
  }
  expect(b.server.urls.map(url => url.slice(-10))).toEqual(["2026-09-20", "2026-09-21"]);
  expect(b.statuses).toEqual(["loading", "ready", "loading", "ready"]);
});

it("drops overtaken requests on a fast pan and keeps the old wind until the new one arrives", async () => {
  const b = await flowing();
  b.move({ lng: 8 });
  await vi.advanceTimersByTimeAsync(300);
  b.move({ lng: 12 });
  await vi.advanceTimersByTimeAsync(500);
  expect(b.server.urls).toHaveLength(2);
  b.move({ lng: 4.62 + 0.4 });
  expect(b.server.signals[1].aborted).toBe(true);
  run(b, 30);
  expect(b.paint.lines.length).toBeGreaterThan(0);
  expect(b.statuses.at(-1)).toBe("loading");
  await vi.advanceTimersByTimeAsync(600);
  expect(b.server.urls).toHaveLength(3);
  expect(b.statuses.at(-1)).toBe("ready");
});

it("reports a failure once and tries again later", async () => {
  const b = browser();
  b.server.fail = true;
  b.flow.update(NOON, "on");
  await vi.advanceTimersByTimeAsync(600);
  expect(b.statuses).toEqual(["loading", "error"]);
  await vi.advanceTimersByTimeAsync(19_000);
  expect(b.server.urls).toHaveLength(1);
  b.server.fail = false;
  await vi.advanceTimersByTimeAsync(2000);
  expect(b.server.urls).toHaveLength(2);
  expect(b.statuses).toEqual(["loading", "error", "ready"]);
});

it("says which moments have no wind yet, without treating them as failures", async () => {
  const b = browser();
  b.server.knownUntil = NOON;
  b.flow.update(NOON, "on");
  await vi.advanceTimersByTimeAsync(600);
  expect(b.statuses).toEqual(["loading", "ready"]);
  b.flow.update(NOON + HOUR, "on");
  expect(b.statuses.at(-1)).toBe("missing");
  run(b, 30);
  expect(b.paint.lines).toEqual([]);
  b.flow.update(NOON - HOUR, "on");
  expect(b.statuses.at(-1)).toBe("ready");
  b.flow.update(NOON + 24 * HOUR, "on");
  await vi.advanceTimersByTimeAsync(60_000);
  expect(b.statuses.slice(-2)).toEqual(["loading", "missing"]);
  expect(b.server.urls).toHaveLength(2);
});

it("does not pass off one day's wind as another's when that day fails", async () => {
  const b = await flowing();
  b.server.fail = true;
  b.flow.update(NOON + 48 * HOUR, "on");
  expect(b.pending()).toBe(1);
  await vi.advanceTimersByTimeAsync(600);
  expect(b.statuses.at(-1)).toBe("error");
  expect(b.pending()).toBe(0);
  expect(b.paint.lines).toEqual([]);
});

it("says so when the map is too far out, and comes back without asking again", async () => {
  const b = await flowing();
  b.move({ zoom: 3 });
  expect(b.statuses.at(-1)).toBe("far");
  expect(b.pending()).toBe(0);
  b.move({ zoom: 11 });
  expect(b.statuses.at(-1)).toBe("ready");
  expect(b.pending()).toBe(1);
  await vi.advanceTimersByTimeAsync(5000);
  expect(b.server.urls).toHaveLength(1);
});

it("caps the frame rate and pixel ratio by level", async () => {
  const b = await flowing();
  const paints = (hertz: number) => {
    const start = b.paint.count;
    for (let i = 0; i < hertz; i++) b.frame(1000 / hertz);
    return b.paint.count - start;
  };
  b.frame();
  expect(paints(120)).toBe(60);
  expect(b.canvas.width).toBe(1200);
  b.flow.update(NOON, "lite");
  b.frame();
  expect(paints(60)).toBe(30);
  expect(b.canvas.width).toBe(800);
});

it("pauses in a hidden tab and resumes without a jump", async () => {
  const b = await flowing();
  run(b, 30);
  const before = b.paint.lines;
  b.hide(true);
  expect(b.pending()).toBe(0);
  b.flow.update(NOON + HOUR, "on");
  expect(b.pending()).toBe(0);
  b.hide(false);
  b.frame(600_000);
  expect(b.paint.lines).toEqual(before);
});

it("draws still arrows under reduced motion, only when something changes", async () => {
  const b = await flowing({ reduced: true });
  expect(b.pending()).toBe(0);
  // 12 by 9 arrows of a shaft and two barbs, also where it rains: nothing falls under reduced motion.
  b.flow.update(NOON, "on", RAIN);
  expect(b.paint.lines).toHaveLength(12 * 9 * 3);
  const [x1, y1, x2, y2] = b.paint.lines[0];
  expect(x2).toBeGreaterThan(x1);
  expect(y2).toBeCloseTo(y1);
  const painted = b.paint.count;
  await vi.advanceTimersByTimeAsync(5000);
  expect(b.paint.count).toBe(painted);
  b.flow.update(NOON + HOUR, "on");
  expect(b.paint.count).toBe(painted + 1);
  b.reduce(false);
  expect(b.pending()).toBe(1);
});

it("fits a new size and rebuilds when the terrain changes", async () => {
  const b = await flowing();
  b.resize(400, 300);
  expect(b.canvas.width).toBe(600);
  run(b, 60);
  const settled = b.paint.lines.length;
  b.fire("terrain");
  b.frame();
  // Every trail starts again from one short piece.
  expect(b.paint.lines.length).toBeLessThan(settled / 3);
  run(b, 60);
  expect(b.paint.lines.length).toBeGreaterThan(settled / 2);
});

it.each(["unmount", "map removal"])("lets go of everything on %s, even mid-request", async how => {
  const b = browser();
  b.flow.update(NOON, "on");
  await vi.advanceTimersByTimeAsync(450);
  if (how === "unmount") b.flow.destroy();
  else b.fire("remove");
  expect(b.server.signals[0].aborted).toBe(true);
  b.flow.update(NOON + 48 * HOUR, "lite");
  await vi.advanceTimersByTimeAsync(300);
  expect(b.held()).toBe(0);
  expect(b.statuses).toEqual(["loading"]);
  b.flow.destroy();
});

it("leaves the wind to the slanted rain where it rains, and keeps it over dry land", async () => {
  const b = await flowing();
  run(b, 30);
  expect(b.paint.lines.length).toBeGreaterThan(100);
  b.flow.update(NOON, "on", RAIN);
  run(b, 180); // the ribbons that were there run out
  expect(b.paint.lines).toEqual([]);
  b.flow.update(NOON, "on", []);
  run(b, 60);
  expect(b.paint.lines.length).toBeGreaterThan(100);
});

it("shares the wind on the ground with the rain until it ends", async () => {
  const b = await flowing();
  expect(windAt(b.wind.current!, 4.62, 46.62)).toEqual({ u: expect.closeTo(20), v: expect.closeTo(0) });
  b.flow.destroy();
  expect(b.wind.current).toBeUndefined();
});

it("reports an error without a 2D context", () => {
  const b = browser({ context: false });
  b.flow.update(NOON, "on");
  b.flow.destroy();
  expect(b.statuses).toEqual(["error"]);
  expect(b.held()).toBe(0);
});

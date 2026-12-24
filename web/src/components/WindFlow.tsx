import { useEffect, useRef, type RefObject } from "react";
import type { Map as MLMap } from "maplibre-gl";
import {
  createWindParticles, eachTrail, fetchWind, gridCovers, groundView, groundWind, sampleScreen, screenWind, stepWind,
  TRAIL, trailShape, utcDate, viewBounds, windGrid,
  type Camera, type GroundView, type GroundWind, type ScreenWind, type WindGrid, type WindHours,
} from "../map/windField";
import { rainAt, type RainField } from "../map/regionRain";
import "./WindFlow.css";

/** "missing": loaded, but nobody has wind for this moment yet. */
export type WindStatus = "loading" | "ready" | "missing" | "error" | "far";
type Level = "on" | "lite";

const DEBOUNCE = 400, RETRY = 20_000;
/** Days and places kept, so playback that loops over midnight UTC does not ask again. */
const KEPT = 4;
// The 4 ms slack keeps display jitter from skipping every other frame.
const FRAME_MS = { on: 1000 / 60 - 4, lite: 1000 / 30 - 4 };
const PARTICLES = { on: { most: 300, area: 4300 }, lite: { most: 110, area: 6000 } };
// Warm, where rain is blue. A dark rim around a light core shows up on satellite, cream and night maps alike.
const RIM = "rgba(62,46,24,0.42)";
/** Widest part of a ribbon in pixels, and how much wider its rim is. */
const RIBBON = 2.8, RIM_EXTRA = 1.6;
/** Core colour per speed band, slow to fast. */
const CORES = ["rgba(226,243,212,0.8)", "rgba(255,246,218,0.88)", "rgba(255,226,164,0.92)"];
const ARROW_GAP = 64;

export type WindMap = Camera & Pick<MLMap, "isMoving" | "on" | "off"> & Partial<Pick<MLMap, "getPixelRatio">>;
const DRY: RainField = [];
interface Wind { grid: WindGrid; date: string; hours: WindHours }

/**
 * Drives one canvas and its wind requests until destroy() or until the map is removed. `current` always holds the
 * wind on the ground at the shown moment, for the rain to fall along.
 */
export function mountWindFlow(canvas: HTMLCanvasElement, map: WindMap, onStatus: (status: WindStatus) => void,
  current: { current: GroundWind | undefined } = { current: undefined }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    onStatus("error");
    return { update: (_instant: number, _level: Level, _rain?: RainField) => {}, destroy: () => {} };
  }

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let input: { instant: number; level: Level; rain: RainField } | undefined;
  let status: WindStatus | undefined;
  let kept: Wind[] = [];
  let shown: Wind | undefined;
  let request: { grid: WindGrid; date: string; controller: AbortController; timer?: ReturnType<typeof setTimeout> } | undefined;
  let moving = map.isMoving();
  let view: GroundView | undefined;
  let field: ScreenWind | undefined;
  let particles = createWindParticles(0);
  let ratio = 0;
  let frame = 0;
  let last: number | undefined;

  const report = (next: WindStatus) => {
    if (next === status) return;
    status = next;
    onStatus(next);
  };

  const clear = () => {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  };

  const drawTrails = () => {
    clear();
    ctx.lineCap = "butt";
    // Every rim goes under every core, so crossing trails stay light.
    ctx.strokeStyle = RIM;
    for (let piece = TRAIL - 1; piece >= 0; piece--) {
      const { alpha, width } = trailShape(particles, piece);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = RIBBON * width + RIM_EXTRA;
      ctx.beginPath();
      eachTrail(particles, piece, (x1, y1, x2, y2) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); });
      ctx.stroke();
    }
    for (let piece = TRAIL - 1; piece >= 0; piece--) {
      const { alpha, width } = trailShape(particles, piece);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = RIBBON * width;
      CORES.forEach((core, band) => {
        ctx.beginPath();
        eachTrail(particles, piece, (x1, y1, x2, y2, own) => {
          if (own !== band) return;
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
        });
        ctx.strokeStyle = core;
        ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
  };

  const drawArrows = () => {
    clear();
    if (!field || !view) return;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let y = ARROW_GAP / 2; y < view.height; y += ARROW_GAP) {
      for (let x = ARROW_GAP / 2; x < view.width; x += ARROW_GAP) {
        const wind = sampleScreen(field, x, y);
        const pace = wind && Math.hypot(wind.x, wind.y);
        if (!pace) continue;
        const length = Math.min(ARROW_GAP * 0.8, 4 + pace * 0.3);
        const dx = wind.x / pace, dy = wind.y / pace;
        const tipX = x + dx * length / 2, tipY = y + dy * length / 2, barb = Math.min(6, length * 0.4);
        ctx.moveTo(x - dx * length / 2, y - dy * length / 2);
        ctx.lineTo(tipX, tipY);
        ctx.moveTo(tipX - (dx + dy * 0.7) * barb, tipY - (dy - dx * 0.7) * barb);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tipX - (dx - dy * 0.7) * barb, tipY - (dy + dx * 0.7) * barb);
      }
    }
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = RIM;
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = CORES[0];
    ctx.stroke();
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!field || !view || !input) return;
    if (last !== undefined && now - last < FRAME_MS[input.level]) return;
    stepWind(particles, field, view, last === undefined ? 0 : (now - last) / 1000);
    last = now;
    drawTrails();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = undefined;
  };

  const schedule = () => {
    if (moving || !field || motion.matches) {
      stop();
      if (!moving && field) drawArrows();
      else clear();
    } else if (document.hidden) {
      stop();
    } else if (!frame) {
      frame = requestAnimationFrame(tick);
    }
  };

  const rebuild = () => {
    const wind = shown && input && groundWind(shown.grid, shown.hours, input.instant);
    // A request on its way or waiting to retry has reported its own status.
    if (wind && !request) report(wind.u.every(Number.isNaN) ? "missing" : "ready");
    current.current = wind;
    // Slanted rain shows the wind where it falls. Under reduced motion nothing falls, so the arrows stay.
    const rain = motion.matches ? DRY : input?.rain ?? DRY;
    field = !moving && view && wind ? screenWind(view, wind, (lng, lat) => rainAt(rain, lng, lat) !== null) : undefined;
    schedule();
  };

  const cancel = () => {
    clearTimeout(request?.timer);
    request?.controller.abort();
    request = undefined;
  };

  const load = async (wanted: NonNullable<typeof request>) => {
    const { grid, date, controller } = wanted;
    try {
      const hours = await fetchWind(grid, date, controller.signal);
      if (request !== wanted) return;
      request = undefined;
      shown = { grid, date, hours };
      kept = [shown, ...kept].slice(0, KEPT);
    } catch {
      if (request !== wanted) return;
      wanted.timer = setTimeout(load, RETRY, wanted);
      // Another day's wind must not stand in once this day is known to be missing.
      if (shown?.date !== date) shown = undefined;
      report("error");
    }
    rebuild();
  };

  /** Picks the wind for the current view and day, and asks for it when nothing loaded or on its way covers it. */
  const choose = () => {
    if (!view || !input) return;
    const bounds = viewBounds(view), grid = windGrid(bounds), date = utcDate(input.instant);
    if (!grid) {
      cancel();
      shown = undefined;
      report("far");
      return;
    }
    const serves = (wind: { grid: WindGrid; date: string }) => wind.date === date && gridCovers(wind.grid, bounds, grid);
    const found = shown && serves(shown) ? shown : kept.find(serves);
    if (found) {
      cancel();
      shown = found;
    } else if (!request || !serves(request)) {
      cancel();
      const wanted: NonNullable<typeof request> = { grid, date, controller: new AbortController() };
      request = wanted;
      wanted.timer = setTimeout(load, DEBOUNCE, wanted);
      report("loading");
    }
  };

  /** The camera, the canvas or the level changed: every trail starts again. */
  const settle = () => {
    if (!input || moving) return;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const screen = window.devicePixelRatio || 1, drawn = map.getPixelRatio?.() ?? screen;
    ratio = input.level === "lite" ? 1 : Math.min(1.5, screen);
    // The map only has more pixels than the screen for an export or a film, which needs trails as sharp as the map.
    if (drawn > screen) ratio = drawn;
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    // Assigning a size reallocates the canvas even when it is the same.
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    view = groundView(map, width, height);
    const { most, area } = PARTICLES[input.level];
    particles = createWindParticles(Math.min(most, Math.round(width * height / area)));
    choose();
    rebuild();
  };

  const onMoveStart = () => { moving = true; rebuild(); };
  const onMoveEnd = () => { moving = false; settle(); };

  const observer = new ResizeObserver(settle);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", rebuild);

  let destroyed = false;
  const destroy = () => {
    destroyed = true;
    current.current = undefined;
    cancel();
    stop();
    observer.disconnect();
    document.removeEventListener("visibilitychange", schedule);
    motion.removeEventListener("change", rebuild);
    map.off("movestart", onMoveStart);
    map.off("moveend", onMoveEnd);
    map.off("terrain", settle);
    map.off("remove", onRemove);
  };
  const onRemove = () => { clear(); destroy(); };
  map.on("movestart", onMoveStart);
  map.on("moveend", onMoveEnd);
  map.on("terrain", settle);
  map.on("remove", onRemove);

  return {
    update: (instant: number, level: Level, rain: RainField = DRY) => {
      if (destroyed) return;
      const before = input;
      input = { instant, level, rain };
      if (before?.level !== level) settle();
      else if (before.instant !== instant) { choose(); rebuild(); }
      else if (before.rain !== rain) rebuild();
    },
    destroy,
  };
}

interface Props {
  map: MLMap;
  /** UTC, ms. */
  instant: number;
  level: Level;
  /** Streamlines leave out the places where it rains. */
  rain: RainField;
  wind: RefObject<GroundWind | undefined>;
  onStatus: (status: WindStatus) => void;
}

export function WindFlow({ map, instant, level, rain, wind, onStatus }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const flow = useRef<ReturnType<typeof mountWindFlow>>(null);
  const report = useRef(onStatus);
  report.current = onStatus;
  useEffect(() => {
    flow.current = mountWindFlow(canvas.current!, map, status => report.current(status), wind);
    return () => flow.current?.destroy();
  }, [map, wind]);
  useEffect(() => { flow.current?.update(instant, level, rain); }, [map, wind, instant, level, rain]);
  return <canvas ref={canvas} className="wind-flow" aria-hidden="true" />;
}

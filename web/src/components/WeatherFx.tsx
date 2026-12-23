import { useEffect, useRef } from "react";
import {
  createParticles, eachParticle, fxCounts, fxVelocity, hazeAlpha, mistPuffs, stepParticles,
  type FxCounts, type FxEffect, type FxVelocity,
} from "../map/weatherParticles";
import "./WeatherFx.css";

interface Props {
  effect: FxEffect;
  level: "on" | "lite";
  bearing: number;
  pitch: number;
  night: boolean;
}

// The 4 ms slack keeps display jitter from turning 30 fps into 20.
const LITE_FRAME_MS = 1000 / 30 - 4;
// A dark rim around a light core shows up on satellite, cream and night maps alike.
const RIM = "rgba(34,52,78,0.32)";

/** Drives one canvas until destroy(). update() changes the weather or camera and keeps every particle where it is. */
export function mountWeatherFx(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { update: (_: Props) => {}, destroy: () => {} };

  const particles = createParticles();
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const size = { width: 0, height: 0 };
  let ratio = 0;
  let frame = 0;
  let last: number | undefined;
  let scene: { props: Props; counts: FxCounts; velocity: FxVelocity; moving: boolean } | undefined;

  const streaks = (kind: "rain" | "wind", seconds: number, core: string) => {
    const { counts, velocity } = scene!;
    if (!counts[kind]) return;
    ctx.beginPath();
    eachParticle(particles, kind, counts[kind], size, (x, y, depth) => {
      ctx.moveTo(x, y);
      ctx.lineTo(x - velocity[kind].x * depth * seconds, y - velocity[kind].y * depth * seconds);
    });
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = RIM;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = core;
    ctx.stroke();
  };

  const draw = () => {
    if (!scene) return;
    const { props: { effect, pitch, night }, counts } = scene;
    const { width, height } = size;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const alpha = hazeAlpha(effect, pitch, night);
    if (alpha.cloud) {
      ctx.fillStyle = `rgba(${night ? "44,52,68" : "112,120,132"},${alpha.cloud})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (alpha.puff) {
      const rgb = night ? "140,150,168" : "232,236,240";
      const veil = ctx.createLinearGradient(0, 0, 0, height);
      veil.addColorStop(0, `rgba(${rgb},${alpha.top})`);
      veil.addColorStop(1, `rgba(${rgb},${alpha.bottom})`);
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, width, height);
      const { radius, xs } = mistPuffs(particles.mistX, size);
      const y = height * 0.35;
      for (const x of xs) {
        const puff = ctx.createRadialGradient(x, y, 0, x, y, radius);
        puff.addColorStop(0, `rgba(${rgb},${alpha.puff})`);
        puff.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = puff;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }

    ctx.lineCap = "round";
    streaks("rain", 0.02, "rgba(228,239,250,0.8)");
    streaks("wind", 0.12, "rgba(244,247,250,0.5)");
    if (counts.snow) {
      ctx.beginPath();
      eachParticle(particles, "snow", counts.snow, size, (x, y, depth) => {
        const radius = depth * 3;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      });
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = RIM;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.fill();
    }
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!scene) return;
    if (scene.props.level === "lite" && last !== undefined && now - last < LITE_FRAME_MS) return;
    stepParticles(particles, scene.counts, scene.velocity, size, last === undefined ? 0 : (now - last) / 1000);
    last = now;
    draw();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    last = undefined;
  };

  const schedule = () => {
    if (!scene?.moving) {
      stop();
      draw();
    } else if (document.hidden) {
      stop();
    } else if (!frame) {
      frame = requestAnimationFrame(tick);
    }
  };

  const fit = () => {
    if (!scene) return;
    const nextRatio = scene.props.level === "lite" ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width === size.width && height === size.height && nextRatio === ratio) return;
    Object.assign(size, { width, height });
    ratio = nextRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    // Setting the size cleared the canvas, and the next animation frame comes only after a paint.
    draw();
  };

  const update = (props: Props) => {
    const counts = fxCounts(props.effect, motion.matches ? "off" : props.level);
    scene = {
      props,
      counts,
      velocity: fxVelocity(props.effect, props.bearing, props.pitch),
      moving: !motion.matches && (props.effect.mist > 0 || counts.rain + counts.snow + counts.wind > 0),
    };
    fit();
    schedule();
  };
  const onMotionChange = () => { if (scene) update(scene.props); };

  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", onMotionChange);

  return {
    update,
    destroy: () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      motion.removeEventListener("change", onMotionChange);
    },
  };
}

export function WeatherFx({ effect, level, bearing, pitch, night }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fx = useRef<ReturnType<typeof mountWeatherFx>>(null);
  useEffect(() => {
    fx.current = mountWeatherFx(canvas.current!);
    return () => fx.current?.destroy();
  }, []);
  useEffect(() => {
    fx.current?.update({ effect, level, bearing, pitch, night });
  }, [effect, level, bearing, pitch, night]);
  return <canvas ref={canvas} className="weather-fx" aria-hidden="true" />;
}

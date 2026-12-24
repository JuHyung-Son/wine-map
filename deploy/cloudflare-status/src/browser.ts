import { TARGETS, type RegionId } from "./config";
import type { Lang, TEXT } from "./text";

type T = (typeof TEXT)[Lang];

/** Six tiles are about what one map screen asks for. */
const BATCH_REGIONS: RegionId[] = ["france", "italy", "us", "germany", "chile", "australia"];
const TIMEOUT_MS = 10_000;

const batch = (role: "terrain" | "imagery") =>
  BATCH_REGIONS.map((region) => TARGETS.find((t) => t.region === region && t.role === role)!.url);

/** Hosts the page's script may reach (Content-Security-Policy). */
export const BROWSER_HOSTS = ["https://winegis.com", "https://tiles.winegis.com", "https://server.arcgisonline.com"];

export const MEASUREMENTS = [
  // winegis.com sends no CORS header, so only the arrival of its answer can be seen, not its status or body.
  { id: "home", mode: "no-cors", urls: ["https://winegis.com/"] },
  { id: "terrain", mode: "cors", urls: batch("terrain") },
  { id: "satellite", mode: "cors", urls: batch("imagery") },
] as const;

/**
 * Runs in the visitor's browser. "no-store" already skips the browser cache; a cache-busting query would also
 * skip Esri's CDN cache, which visitors of the map do use. One measurement at a time, so they do not share bandwidth.
 */
const SCRIPT = `
const root = document.getElementById("browser"), button = root.querySelector("button");
const show = (id, text, failed) => {
  const cell = document.getElementById("browser-" + id);
  cell.textContent = text;
  cell.className = failed ? "failed" : "";
};
async function measure({ mode, urls }) {
  const controller = new AbortController();
  let late = false;
  const timer = setTimeout(() => { late = true; controller.abort(); }, data.timeout);
  const started = performance.now();
  try {
    await Promise.all(urls.map(async (url) => {
      const response = await fetch(url, { mode, cache: "no-store", credentials: "omit", signal: controller.signal });
      if (mode === "cors" && response.status !== 200) throw new Error("HTTP " + response.status);
      await response.arrayBuffer();
    }));
    return [Math.round(performance.now() - started).toLocaleString("en-US") + " ms", false];
  } catch {
    controller.abort(); // the rest of a failed batch must not slow the next measurement
    return [late ? data.timedOut : data.failed, true];
  } finally {
    clearTimeout(timer);
  }
}
let running = false;
async function run() {
  if (running) return;
  running = true;
  button.setAttribute("aria-disabled", "true");
  for (const m of data.measurements) show(m.id, data.measuring, false);
  for (const m of data.measurements) show(m.id, ...await measure(m));
  button.removeAttribute("aria-disabled");
  running = false;
}
button.addEventListener("click", run);
run();`;

export function browserScript(t: T): string {
  const { measuring, failed, timedOut } = t.browser;
  const data = { measurements: MEASUREMENTS, timeout: TIMEOUT_MS, measuring, failed, timedOut };
  return `(() => {\nconst data = ${JSON.stringify(data).replaceAll("<", "\\u003c")};${SCRIPT}\n})();`;
}

/** The nonce must be the one in the response's Content-Security-Policy. */
export function browserSection(t: T, nonce: string): string {
  const b = t.browser;
  const rows = MEASUREMENTS.map(({ id }) =>
    `<tr data-measurement="${id}"><th scope="row">${b.targets[id]}</th><td>${b.requests[id]}</td><td class="num"><output id="browser-${id}">–</output></td></tr>`).join("");
  return `<section id="browser"><div class="head"><h2>${b.title}</h2><button type="button">${b.retest}</button></div>
<div class="card scroll" tabindex="0" role="region" aria-label="${b.title}"><table><thead><tr><th scope="col">${b.target}</th><th scope="col">${b.request}</th><th scope="col">${t.time}</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="muted">${b.note}</p></section>
<script nonce="${nonce}">${browserScript(t)}</script>`;
}

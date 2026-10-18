// Google Analytics 4. On only in the production build, on the public host, and
// when VITE_GA_ID (the GA4 measurement ID, e.g. G-XXXXXXX) is set at build time
// (web/.env.production). Local runs and the browser scripts send nothing.

type Params = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID = (import.meta.env.VITE_GA_ID as string | undefined)?.trim();
const HOSTS = ["winegis.com"];
let on = false;

/** Load gtag.js once. Page views are sent by GA itself (each page is a full load). */
export function initAnalytics() {
  if (on || !GA_ID || import.meta.env.DEV || !HOSTS.includes(location.hostname)) return;
  on = true;
  window.dataLayer = window.dataLayer || [];
  // gtag must push the arguments object, not an array
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
  trackErrors();
}

/** One custom event. No-op when analytics is off. */
export function track(name: string, params: Params = {}) {
  if (on) window.gtag?.("event", name, params);
}

/** Uncaught errors as GA "exception" events, at most a few per page. */
function trackErrors() {
  let left = 10;
  const send = (msg: string) => {
    if (left-- <= 0) return;
    track("exception", { description: msg.slice(0, 150), fatal: false });
  };
  window.addEventListener("error", (e) => send(`${e.message} @ ${(e.filename || "").split("/").pop()}:${e.lineno}`));
  window.addEventListener("unhandledrejection", (e) => send(`promise: ${String((e.reason as Error)?.message ?? e.reason)}`));
}

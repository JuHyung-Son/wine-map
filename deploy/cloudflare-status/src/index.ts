import { sendAlert } from "./alert";
import { BROWSER_HOSTS } from "./browser";
import { renderPage } from "./page";
import { probeAll } from "./probe";
import { advance, loadState, overall, STATE_KEY, summarize, type State } from "./state";
import { pickLang } from "./text";

export interface Env {
  STATUS_KV: KVNamespace;
  ALERT_WEBHOOK_URL?: string;
}

const HEADERS = {
  "Cache-Control": "public, max-age=30",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};
const csp = (nonce: string) =>
  `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self' ${BROWSER_HOSTS.join(" ")}; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

const text = (status: number, body: string, headers: HeadersInit = {}) =>
  new Response(body, { status, headers: { ...HEADERS, "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", ...headers } });

function json(state: State | null): Response {
  const body = state
    ? { status: overall(state.latest), checked_at: new Date(state.latest.at).toISOString(), summary: summarize(state), ...state }
    : { status: "unknown", checked_at: null };
  return new Response(JSON.stringify(body), {
    headers: { ...HEADERS, "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });
}

export default {
  async scheduled(controller, env) {
    const previous = await loadState(env.STATUS_KV);
    const { state, transitions } = advance(previous, await probeAll(controller.scheduledTime));
    // Stored first: a run that cannot be stored would find the same change, and send it, every five minutes.
    await env.STATUS_KV.put(STATE_KEY, JSON.stringify(state));
    await sendAlert(env.ALERT_WEBHOOK_URL, transitions, state.latest.at);
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:" && !LOCAL_HOSTS.includes(url.hostname)) {
      url.protocol = "https:";
      return Response.redirect(url.href, 301);
    }
    if (request.method !== "GET" && request.method !== "HEAD") return text(405, "method not allowed", { Allow: "GET, HEAD" });
    if (url.pathname !== "/" && url.pathname !== "/api/status.json") return text(404, "not found");
    let state: State | null;
    try {
      state = await loadState(env.STATUS_KV);
    } catch (error) {
      console.error(error);
      return text(503, "status data unavailable", { "Retry-After": "60" });
    }
    if (url.pathname === "/api/status.json") return json(state);
    const lang = pickLang(url.searchParams.get("lang"), request.headers.get("Accept-Language"));
    const nonce = crypto.randomUUID();
    return new Response(renderPage(state, lang, Date.now(), nonce), {
      headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8", "Content-Language": lang, "Content-Security-Policy": csp(nonce), Vary: "Accept-Language" },
    });
  },
} satisfies ExportedHandler<Env>;

import { browserSection } from "./browser";
import { COMPONENTS, REGIONS, TARGETS, type ComponentId, type RegionId } from "./config";
import type { Result, Status } from "./probe";
import { DAY, dayOf, DAYS_KEPT, overall, percentile, summarize, uptime, type Day, type Incident, type Point, type State } from "./state";
import { LANGS, TEXT, type Lang } from "./text";

type T = (typeof TEXT)[Lang];

/** Three missed runs. */
const STALE_MS = 15 * 60_000 + 60_000;
const ICON: Record<Status, string> = { operational: "✓", degraded: "!", outage: "✕" };

export const escapeHTML = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const time = (t: number, zone: "KST" | "UTC") =>
  `${new Date(t + (zone === "KST" ? 9 * 3_600_000 : 0)).toISOString().slice(0, 16).replace("T", " ")} ${zone}`;
const percent = (v: number | undefined, digits = 2) => (v === undefined ? "–" : `${(v * 100).toFixed(digits)}%`);
const millis = (v: number | undefined) => (v === undefined ? "–" : `${v.toLocaleString("en-US")} ms`);

export function formatTTL(seconds: number): string {
  for (const [unit, size] of [["d", 86400], ["h", 3600], ["m", 60]] as const) {
    if (seconds >= size) return `${Math.floor(seconds / size)}${unit}`;
  }
  return `${seconds}s`;
}

const badge = (status: Status, t: T) => `<span class="badge ${status}"><i aria-hidden="true">${ICON[status]}</i>${t.status[status]}</span>`;

function dayBars(days: Day[], at: number, t: T): string {
  const byDay = new Map(days.map((d) => [d.d, d]));
  const bars = Array.from({ length: DAYS_KEPT }, (_, i) => {
    const d = dayOf(at - (DAYS_KEPT - 1 - i) * DAY), day = byDay.get(d);
    const color = !day ? "none" : day.outage ? "outage" : day.degraded ? "degraded" : "operational";
    const detail = day
      ? `${percent(uptime([day]))} · ${day.n}${t.checks} · ${t.status.degraded} ${day.degraded} · ${t.status.outage} ${day.outage}`
      : t.noRecord;
    return `<rect class="${color}" x="${i * 6}" width="4" height="28" rx="1"><title>${d} · ${detail}</title></rect>`;
  }).join("");
  const label = `${t.uptime90} ${percent(uptime(days))}`;
  return `<svg class="days" viewBox="0 0 538 28" preserveAspectRatio="none" role="img" aria-label="${label}">${bars}</svg>
<div class="ends"><span>${t.daysAgo}</span><span>${label}</span><span>${t.today}</span></div>`;
}

const W = 240, H = 44;

/** Median latency of each run over 24 hours. A missed run, or one without an answer, breaks the line. */
export function sparkline(points: Point[], component: ComponentId, at: number, t: T): string {
  const values = points.map((p) => ({ t: p.t, v: percentile(p.ms[component], 50) }));
  const known = values.flatMap((p) => (p.v === undefined ? [] : [p.v]));
  if (!known.length) return `<p class="muted">${t.noRecord}</p>`;
  const max = Math.max(...known);
  let path = "", last: number | undefined;
  for (const p of values) {
    if (p.v === undefined) { last = undefined; continue; }
    const x = W - ((at - p.t) / DAY) * W, y = H - 2 - (p.v / max) * (H - 6);
    const joined = last !== undefined && p.t - last <= STALE_MS;
    // A zero-length segment draws a dot with round caps, so a run between two gaps stays visible.
    path += joined ? `L${x.toFixed(1)} ${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    last = p.t;
  }
  const p95 = percentile(points.flatMap((p) => p.ms[component]), 95);
  const label = `p50 ${millis(percentile(known, 50))} · p95 ${millis(p95)} · max ${millis(max)}`;
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${t.latency}: ${label}"><title>${label}</title><line x1="0" x2="${W}" y1="${H - 2}" y2="${H - 2}"/><path d="${path}"/></svg>
<div class="ends"><span>${t.latency}</span><span>p95 ${millis(p95)}</span></div>`;
}

function componentCard(state: State, c: ComponentId, t: T): string {
  return `<section class="card component"><header><h3>${escapeHTML(t.components[c])}</h3>${badge(state.latest.components[c], t)}</header>
<div class="charts"><div>${dayBars(state.days[c], state.latest.at, t)}</div><div>${sparkline(state.points, c, state.latest.at, t)}</div></div></section>`;
}

function cells(result: Result | undefined, t: T): string {
  if (!result) return `<td>–</td><td>–</td><td>–</td>`;
  const slow = result.status !== "operational";
  const mark = slow ? `<i class="${result.status}" title="${t.status[result.status]}">${ICON[result.status]}</i> ` : "";
  const title = result.reason ? ` title="${escapeHTML(result.reason)}"` : "";
  const ttl = result.ttl === undefined ? "–" : formatTTL(result.ttl);
  return `<td class="num"${title}>${mark}${result.http !== undefined && result.http !== 200 ? `HTTP ${result.http}` : millis(result.ms)}</td>
<td>${result.cache ? `<span class="cache ${result.cache.toLowerCase()}">${result.cache}</span>` : "–"}</td>
<td class="num">${ttl}${result.ttlWarning ? ` <span class="warn" title="${t.shortTTL}" role="img" aria-label="${t.shortTTL}">⚠</span>` : ""}</td>`;
}

function regionTable(state: State, t: T): string {
  const results = new Map(state.latest.results.map((r) => [r.id, r]));
  const of = (region: RegionId, role: "terrain" | "imagery") => results.get(TARGETS.find((x) => x.region === region && x.role === role)?.id ?? "");
  const rows = REGIONS.map((r) => `<tr><th scope="row">${t.regions[r]}</th>${cells(of(r, "terrain"), t)}${cells(of(r, "imagery"), t)}</tr>`).join("");
  const heads = `<th scope="col">${t.time}</th><th scope="col">${t.cache}</th><th scope="col">TTL</th>`;
  return `<div class="card scroll" tabindex="0" role="region" aria-label="${t.regionsTitle}"><table><thead><tr><th rowspan="2" scope="col">${t.region}</th><th colspan="3" scope="colgroup">${t.terrain}</th><th colspan="3" scope="colgroup">${t.satellite}</th></tr><tr>${heads}${heads}</tr></thead><tbody>${rows}</tbody></table></div>
<p class="muted">${t.regionsNote}</p>`;
}

function timeline(incidents: Incident[], t: T): string {
  if (!incidents.length) return `<div class="card"><p>${t.noIncidents}</p></div>`;
  return `<ol class="card incidents">${incidents.map((i) => {
    const end = i.end === undefined ? `<strong>${t.ongoing}</strong>` : `${time(i.end, "KST")} (${Math.round((i.end - i.start) / 60_000)}${t.minutes})`;
    return `<li>${badge(i.status, t)}<div><h3>${escapeHTML(t.components[i.component])}</h3><p>${escapeHTML(i.detail)}</p><p class="muted">${time(i.start, "KST")} → ${end}</p></div></li>`;
  }).join("")}</ol>`;
}

const CSS = `:root{--bg:#FAF8F5;--card:#FFFFFF;--wine:#6B1D2F;--ink:#2B2326;--muted:#6F6468;--line:#E8E1D9;--ok:#2F7D4F;--slow:#D69A1E;--down:#C0352B;color-scheme:light}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Apple SD Gothic Neo","Noto Sans KR","Hiragino Sans","Noto Sans JP",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
main,.top{max-width:1040px;margin:0 auto;padding:0 20px}.top{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;justify-content:space-between;padding-top:24px;padding-bottom:20px}
a{color:var(--wine)}.brand{font-size:20px;font-weight:700;text-decoration:none}nav{display:flex;flex-wrap:wrap;gap:0 14px}nav a{padding:6px 0;display:inline-block;font-size:14px}nav a[aria-current]{font-weight:700;text-decoration:none}
h1,h2,h3,p{margin:0}h1{font-size:26px;line-height:1.3;text-wrap:balance}h2{font-size:19px;color:var(--wine);margin:36px 0 12px}h3{font-size:16px}
.muted{color:var(--muted);font-size:13px}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px 20px}
.banner{color:#fff;border:0;padding:24px}.banner.operational{background:var(--ok)}.banner.degraded{background:#8A5A00}.banner.outage{background:var(--down)}.banner.unknown{background:#625A5D}
.meta{display:flex;flex-wrap:wrap;gap:4px 28px;margin:14px 0 0;font-size:14px}.meta dt{color:var(--muted);display:inline}.meta dd{display:inline;margin:0 0 0 6px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:20px}.stats strong{display:block;font-size:26px;line-height:1.3;color:var(--wine);font-variant-numeric:tabular-nums}.stats span{font-size:14px}
.component{margin-bottom:12px}.component header{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}
.charts{display:grid;grid-template-columns:2fr 1fr;gap:28px;align-items:end}svg{display:block;width:100%}.days{height:28px}.spark{height:44px}
rect.operational{fill:var(--ok)}rect.degraded{fill:var(--slow)}rect.outage{fill:var(--down)}rect.none{fill:var(--line)}rect:hover{opacity:.7}
.spark path{fill:none;stroke:var(--wine);stroke-width:2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}.spark line{stroke:var(--line);vector-effect:non-scaling-stroke}
.ends{display:flex;justify-content:space-between;gap:8px;margin-top:6px;color:var(--muted);font-size:12px}
.badge{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:600;white-space:nowrap}i{font-style:normal}.badge i{width:18px;height:18px;border-radius:50%;color:#fff;font-size:12px;line-height:18px;text-align:center}
.operational>i{background:var(--ok)}.degraded>i{background:#8A5A00}.outage>i{background:var(--down)}td i{font-weight:700}i.degraded{color:#8A5A00}i.outage{color:var(--down)}
.scroll{overflow-x:auto;padding:6px 20px}table{width:100%;border-collapse:collapse;font-size:14px;white-space:nowrap}th,td{padding:9px 14px 9px 0;text-align:left;font-weight:400}tbody tr{border-top:1px solid var(--line)}thead th{color:var(--muted);font-size:13px;padding-bottom:4px}tbody th{font-weight:600}.num{font-variant-numeric:tabular-nums}
.cache{font-size:12px;font-weight:600;padding:2px 7px;border-radius:5px;background:#F1ECE6;color:#5A5053}.cache.hit{background:#E4F1E8;color:#1F6039}.warn{color:#8A5A00}.scroll+.muted{margin-top:8px}
.head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 16px;margin:36px 0 12px}.head h2{margin:0}
button{font:inherit;font-size:14px;font-weight:600;color:var(--wine);background:var(--card);border:1px solid var(--line);border-radius:8px;padding:6px 14px;cursor:pointer}button:hover{border-color:var(--wine)}button[aria-disabled]{color:var(--muted);border-color:var(--line);cursor:default}output.failed{color:var(--down)}#browser table{white-space:normal}#browser tr>:last-child{padding-right:0}
.incidents{list-style:none;margin:0}.incidents li{display:grid;grid-template-columns:110px 1fr;gap:12px;padding:14px 0}.incidents li+li{border-top:1px solid var(--line)}.incidents.card{padding-top:4px;padding-bottom:4px}
footer{padding:28px 0 48px}
@media(max-width:720px){.stats{grid-template-columns:1fr 1fr}.charts{grid-template-columns:1fr;gap:18px}h1{font-size:22px}.incidents li{grid-template-columns:1fr;gap:4px}}`;

export function renderPage(state: State | null, lang: Lang, now: number, nonce: string): string {
  const t = TEXT[lang];
  const stale = !!state && now - state.latest.at > STALE_MS;
  const status = state && !stale ? overall(state.latest) : "unknown";
  const headline = !state ? t.noData : stale ? t.stale : t.banner[overall(state.latest)];
  const nav = Object.entries(LANGS).map(([code, name]) =>
    `<a href="/?lang=${code}" lang="${code}" hreflang="${code}"${code === lang ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  const alternates = [...Object.keys(LANGS).map((code) => [code, `?lang=${code}`]), ["x-default", ""]]
    .map(([code, query]) => `<link rel="alternate" hreflang="${code}" href="https://status.winegis.com/${query}">`).join("");
  const browser = browserSection(t, nonce);
  let body = `<p class="muted" style="margin-top:14px">${t.noDataHint}</p>\n${browser}`;
  if (state) {
    const s = summarize(state), { at, colo } = state.latest;
    const facts = [
      [t.checked, `<time datetime="${new Date(at).toISOString()}">${time(at, "KST")} · ${time(at, "UTC")}</time>`],
      ...(state.version ? [[t.deployed, `<code>${escapeHTML(state.version.commit.slice(0, 7))}</code>`], [t.data, `<code>${escapeHTML(state.version.dataVersion)}</code>`]] : []),
      ...(colo ? [[t.from, `Cloudflare ${escapeHTML(colo)}`]] : []),
    ];
    const stats = [
      [t.tileP95, millis(s.tileP95), t.last24h], [t.hitRatio, percent(s.hitRatio, 1), t.last24h],
      [t.imageryP95, millis(s.imageryP95), t.last24h], [t.uptime30, percent(s.uptime30), t.last30d],
    ];
    body = `<dl class="meta">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
<div class="stats">${stats.map(([k, v, w]) => `<div class="card"><span>${k}</span><strong>${v}</strong><span class="muted">${w}</span></div>`).join("")}</div>
<h2>${t.componentsTitle}</h2>${COMPONENTS.map((c) => componentCard(state, c, t)).join("")}
<div class="head"><h2>${t.regionsTitle}</h2><span class="muted">${t.regionsBasis}</span></div>${regionTable(state, t)}
${browser}
<h2>${t.incidentsTitle}</h2>${timeline(state.incidents, t)}`;
  }
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="300"><title>${t.title}</title>${alternates}<link rel="icon" href="data:,"><style>${CSS}</style></head>
<body><div class="top"><a class="brand" href="https://winegis.com/">WineGIS</a><nav aria-label="${t.language}">${nav}</nav></div>
<main><div class="card banner ${status}"><h1>${headline}</h1></div>
${body}
<footer class="muted"><p>${t.method} <a href="/api/status.json">JSON</a></p></footer></main></body></html>`;
}

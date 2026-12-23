import { COMPONENTS, TARGETS, type ComponentId } from "./config";
import type { Snapshot, Status, Version } from "./probe";

const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const DAYS_KEPT = 90;
export const INCIDENT_DAYS = 14;

/** One run: latencies of the targets that answered, per component. */
export interface Point {
  t: number;
  ms: Record<ComponentId, number[]>;
  /** Static tiles from the edge cache, and all that answered. */
  hits: [number, number];
}

/** Checks of one component on one day in Korea. */
export interface Day {
  d: string;
  n: number;
  degraded: number;
  outage: number;
}

export interface Incident {
  component: ComponentId;
  /** The worst status so far. */
  status: Exclude<Status, "operational">;
  start: number;
  end?: number;
  detail: string;
}

/**
 * Everything the page shows, in one KV value: a run is then a single write (288 a day of the free plan's 1,000),
 * and no reader sees half of one.
 */
export interface State {
  schema: 1;
  latest: Snapshot;
  /** The last version read, kept while the site is down. */
  version?: Version;
  points: Point[];
  days: Record<ComponentId, Day[]>;
  /** Newest first. */
  incidents: Incident[];
}

export interface Transition {
  component: ComponentId;
  from: Status;
  to: Status;
  detail: string;
}

export const STATE_KEY = "state";

/** null before the first run. Throws on an unreadable value, so that a run never replaces the history with nothing. */
export async function loadState(kv: KVNamespace): Promise<State | null> {
  const state = await kv.get<State>(STATE_KEY, "json");
  if (state && state.schema !== 1) throw new Error("unknown state schema");
  return state;
}

export const dayOf = (t: number) => new Date(t + 9 * HOUR).toISOString().slice(0, 10);

const NAMES = new Map(TARGETS.map((t) => [t.id, t]));
const RANK: Record<Status, number> = { operational: 0, degraded: 1, outage: 2 };

function detailOf(snapshot: Snapshot, component: ComponentId): string {
  const bad = snapshot.results.filter((r) => NAMES.get(r.id)?.component === component && r.status !== "operational")
    .sort((a, b) => RANK[b.status] - RANK[a.status]);
  const shown = bad.slice(0, 3).map((r) => `${NAMES.get(r.id)!.name}: ${r.reason}`).join(", ");
  return bad.length > 3 ? `${shown}, +${bad.length - 3}` : shown;
}

/** Adds a run to the history and names the components whose status changed. */
export function advance(previous: State | null, snapshot: Snapshot): { state: State; transitions: Transition[] } {
  const { at } = snapshot;
  const component = (id: string) => NAMES.get(id)?.component;
  const ms = Object.fromEntries(COMPONENTS.map((c) =>
    [c, snapshot.results.flatMap((r) => component(r.id) === c && r.http === 200 && r.ms !== undefined ? [r.ms] : [])])) as Record<ComponentId, number[]>;
  const cached = snapshot.results.filter((r) => component(r.id) === "tiles" && r.http === 200);
  const point: Point = { t: at, ms, hits: [cached.filter((r) => r.cache === "HIT").length, cached.length] };

  const today = dayOf(at), oldest = dayOf(at - (DAYS_KEPT - 1) * DAY);
  const days = Object.fromEntries(COMPONENTS.map((c) => {
    const kept = (previous?.days[c] ?? []).filter((d) => d.d >= oldest);
    const last = kept.at(-1)?.d === today ? kept.pop()! : { d: today, n: 0, degraded: 0, outage: 0 };
    const status = snapshot.components[c];
    return [c, [...kept, {
      d: today, n: last.n + 1,
      degraded: last.degraded + (status === "degraded" ? 1 : 0),
      outage: last.outage + (status === "outage" ? 1 : 0),
    }]];
  })) as Record<ComponentId, Day[]>;

  let incidents = previous?.incidents ?? [];
  const transitions: Transition[] = [];
  for (const c of COMPONENTS) {
    const from = previous?.latest.components[c] ?? "operational", to = snapshot.components[c];
    if (from !== to) transitions.push({ component: c, from, to, detail: detailOf(snapshot, c) });
    const open = incidents.find((i) => i.component === c && i.end === undefined);
    if (to === "operational") {
      if (open) incidents = incidents.map((i) => i === open ? { ...i, end: at } : i);
    } else if (!open) {
      incidents = [{ component: c, status: to, start: at, detail: detailOf(snapshot, c) }, ...incidents];
    } else if (RANK[to] > RANK[open.status]) {
      incidents = incidents.map((i) => i === open ? { ...i, status: to, detail: detailOf(snapshot, c) } : i);
    }
  }

  const version = snapshot.version ?? previous?.version;
  return {
    state: {
      schema: 1,
      latest: snapshot,
      ...(version ? { version } : {}),
      points: [...(previous?.points ?? []).filter((p) => p.t > at - DAY), point],
      days,
      incidents: incidents.filter((i) => i.end === undefined || i.end > at - INCIDENT_DAYS * DAY),
    },
    transitions,
  };
}

/** Nearest-rank percentile; undefined without values. */
export function percentile(values: number[], p: number): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

/** Share of checks that were not an outage; a slow check counts as up. */
export function uptime(days: Day[]): number | undefined {
  const n = days.reduce((sum, d) => sum + d.n, 0);
  return n ? 1 - days.reduce((sum, d) => sum + d.outage, 0) / n : undefined;
}

export interface Summary {
  tileP95?: number;
  hitRatio?: number;
  imageryP95?: number;
  uptime30?: number;
}

export function summarize(state: State): Summary {
  const [hits, all] = state.points.reduce(([h, a], p) => [h + p.hits[0], a + p.hits[1]], [0, 0]);
  const oldest = dayOf(state.latest.at - 29 * DAY);
  return {
    tileP95: percentile(state.points.flatMap((p) => p.ms.tiles), 95),
    hitRatio: all ? hits / all : undefined,
    imageryP95: percentile(state.points.flatMap((p) => p.ms.imagery), 95),
    uptime30: uptime(COMPONENTS.flatMap((c) => state.days[c].filter((d) => d.d >= oldest))),
  };
}

export const overall = (snapshot: Snapshot): Status =>
  COMPONENTS.reduce<Status>((worst, c) => RANK[snapshot.components[c]] > RANK[worst] ? snapshot.components[c] : worst, "operational");

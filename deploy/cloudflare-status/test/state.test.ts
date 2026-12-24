import { describe, expect, it } from "vitest";
import { advance, DAY, dayOf, percentile, summarize, uptime, type State } from "../src/state";
import { MIN5, snapshot, T0 } from "./fixtures";

const run = (steps: Parameters<typeof snapshot>[]) => {
  let state: State | null = null;
  const transitions = steps.map((s) => {
    const next = advance(state, snapshot(...s));
    state = next.state;
    return next.transitions;
  });
  return { state: state as unknown as State, transitions };
};

describe("history", () => {
  it("counts the checks of a day in Korea and starts a new one at midnight there", () => {
    expect(dayOf(Date.parse("2026-12-23T14:59:59Z"))).toBe("2026-12-23");
    expect(dayOf(Date.parse("2026-12-23T15:00:00Z"))).toBe("2026-12-24");
    const midnight = Date.parse("2026-12-23T15:00:00Z");
    const { state } = run([[midnight - 2 * MIN5], [midnight - MIN5, { tiles: "degraded", web: "outage" }], [midnight]]);
    expect(state.days.tiles).toEqual([{ d: "2026-12-23", n: 2, degraded: 1, outage: 0 }, { d: "2026-12-24", n: 1, degraded: 0, outage: 0 }]);
    expect(state.days.web[0]).toEqual({ d: "2026-12-23", n: 2, degraded: 0, outage: 1 });
  });

  it("keeps 90 days, 24 hours of latencies and 14 days of incidents", () => {
    const steps: Parameters<typeof snapshot>[] = [];
    for (let i = 0; i < 100; i++) steps.push([T0 + i * DAY, i === 80 || i === 90 ? { web: "outage" } : {}]);
    const { state } = run(steps);
    expect(state.days.web).toHaveLength(90);
    expect(state.days.web[0].d).toBe(dayOf(T0 + 10 * DAY));
    expect(state.points).toHaveLength(1);
    expect(state.incidents.map((i) => i.start)).toEqual([T0 + 90 * DAY]);
    let recent: State | null = null;
    for (let i = 0; i < 300; i++) recent = advance(recent, snapshot(T0 + i * MIN5)).state;
    expect(recent!.points).toHaveLength(288);
  });

  it("leaves failed requests out of the latencies and the hit ratio", () => {
    const { state } = run([[T0, {}, { "tiles-climats": { http: 500, cache: "MISS", ms: 9000 }, "tiles-vineyards": { cache: "MISS" }, "imagery-france": { http: undefined, ms: undefined } }]]);
    expect(state.points[0].hits).toEqual([14, 15]);
    expect(Math.max(...state.points[0].ms.tiles)).toBe(100);
    expect(state.points[0].ms.imagery).toHaveLength(11);
  });

  it("keeps the last version while the site does not answer", () => {
    const down = snapshot(T0 + MIN5, { web: "outage" });
    delete down.version;
    expect(advance(run([[T0]]).state, down).state.version).toEqual({ commit: "8ac90d01bbfada", dataVersion: "20261223-nz" });
  });
});

describe("transitions", () => {
  it("are reported once per change, with one incident from the first failure to the recovery", () => {
    const slow = { "tiles-rioja-terrain": { status: "degraded" as const, reason: "640 ms" } };
    const out = { "tiles-rioja-terrain": { status: "outage" as const, reason: "HTTP 500" } };
    const { state, transitions } = run([
      [T0], [T0 + MIN5, { tiles: "degraded" }, slow], [T0 + 2 * MIN5, { tiles: "degraded" }, slow],
      [T0 + 3 * MIN5, { tiles: "outage" }, out], [T0 + 4 * MIN5, { tiles: "degraded" }, slow], [T0 + 5 * MIN5], [T0 + 6 * MIN5],
    ]);
    expect(transitions.map((t) => t.map((x) => `${x.component} ${x.from} ${x.to} ${x.detail}`))).toEqual([
      [], ["tiles operational degraded Rioja terrain: 640 ms"], [], ["tiles degraded outage Rioja terrain: HTTP 500"],
      ["tiles outage degraded Rioja terrain: 640 ms"], ["tiles degraded operational "], [],
    ]);
    expect(state.incidents).toEqual([{ component: "tiles", status: "outage", start: T0 + MIN5, end: T0 + 5 * MIN5, detail: "Rioja terrain: HTTP 500" }]);
  });

  it("start from operational on the first run, and keep an open incident of any age", () => {
    const first = advance(null, snapshot(T0, { web: "outage" }));
    expect(first.transitions).toMatchObject([{ component: "web", from: "operational", to: "outage" }]);
    expect(advance(first.state, snapshot(T0 + 20 * DAY, { web: "outage" })).state.incidents).toHaveLength(1);
  });
});

describe("summary", () => {
  it("uses the nearest rank", () => {
    expect(percentile([], 95)).toBeUndefined();
    expect(percentile([5], 95)).toBe(5);
    expect(percentile(Array.from({ length: 100 }, (_, i) => 100 - i), 95)).toBe(95);
  });

  it("counts slow checks as uptime and only the last 30 days", () => {
    expect(uptime([])).toBeUndefined();
    expect(uptime([{ d: "", n: 4, degraded: 2, outage: 1 }])).toBe(0.75);
    const { state } = run([[T0, { web: "outage" }], [T0 + 30 * DAY]]);
    expect(summarize(state)).toEqual({ tileP95: 100, hitRatio: 1, imageryP95: 100, uptime30: 1 });
  });
});

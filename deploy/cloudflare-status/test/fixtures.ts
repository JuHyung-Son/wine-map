import { COMPONENTS, TARGETS, type ComponentId } from "../src/config";
import type { Result, Snapshot, Status } from "../src/probe";

export const T0 = Date.parse("2026-12-23T03:00:00Z");
export const MIN5 = 300_000;

/** A run with every target fine, except the given results and component statuses. */
export function snapshot(at: number, components: Partial<Record<ComponentId, Status>> = {}, results: Record<string, Partial<Result>> = {}): Snapshot {
  return {
    at, colo: "ICN", version: { commit: "8ac90d01bbfada", dataVersion: "20261223-nz" },
    components: { ...Object.fromEntries(COMPONENTS.map((c) => [c, "operational"])) as Record<ComponentId, Status>, ...components },
    results: TARGETS.map((t) => ({ id: t.id, status: "operational", ms: 100, http: 200, bytes: 1000, ttl: 604800, cache: "HIT", ...results[t.id] })),
  };
}

export class FakeKV {
  values = new Map<string, string>();
  puts = 0;
  async get(key: string) {
    const value = this.values.get(key);
    return value === undefined ? null : JSON.parse(value);
  }
  async put(key: string, value: string) {
    this.puts++;
    this.values.set(key, value);
  }
}

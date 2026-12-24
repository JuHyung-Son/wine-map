import { COMPONENTS, LATENCY, MIN_EDGE_TTL, TARGETS, type ComponentId, type Target } from "./config";

export type Status = "operational" | "degraded" | "outage";
export type CacheState = "HIT" | "MISS";

export interface Result {
  id: string;
  status: Status;
  /** Time to the last byte; absent when there was no answer. */
  ms?: number;
  http?: number;
  bytes?: number;
  /** Absent when the host says nothing about its cache. */
  cache?: CacheState;
  /** Seconds a shared cache may keep the answer. */
  ttl?: number;
  /** A static tile whose ttl is below MIN_EDGE_TTL. A warning only: visitors still get the tile. */
  ttlWarning?: true;
  /** Why the status is not operational. */
  reason?: string;
}

export interface Version {
  commit: string;
  dataVersion: string;
}

export interface Snapshot {
  /** ms since the epoch */
  at: number;
  /** Cloudflare data centre the tiles were measured from. */
  colo?: string;
  version?: Version;
  components: Record<ComponentId, Status>;
  results: Result[];
}

const TIMEOUT_MS = 10_000;
/** A Worker may have six requests waiting for headers; a seventh would queue, and its wait would count as latency. */
const CONCURRENCY = 6;

export function cacheState(headers: Headers, component: ComponentId): CacheState | undefined {
  const cloudflare = headers.get("cf-cache-status"), cdn = headers.get("x-cache");
  // On another CDN's answer, BYPASS and DYNAMIC describe this Worker's own fetch, not that CDN's cache.
  const value = component === "imagery"
    ? cdn ?? (/^(bypass|dynamic)$/i.test(cloudflare ?? "") ? null : cloudflare)
    : cloudflare ?? cdn;
  // CloudFront's RefreshHit: served from its cache after checking with the origin.
  if (value) return /\b(?:refresh)?hit\b/i.test(value) ? "HIT" : "MISS";
  // The tile Worker's answer has the header only when it comes out of the edge cache.
  return component === "tiles" ? "MISS" : undefined;
}

/** Seconds a shared cache may keep an answer with this Cache-Control. */
export function edgeTTL(cacheControl: string | null): number {
  const value = cacheControl ?? "";
  if (/\b(no-store|no-cache|private)\b/i.test(value)) return 0;
  return Number((value.match(/\bs-maxage=(\d+)/i) ?? value.match(/\bmax-age=(\d+)/i))?.[1] ?? 0);
}

export function judgeLatency(component: ComponentId, ms: number): Status {
  const { ok, slow } = LATENCY[component];
  return ms <= ok ? "operational" : ms <= slow ? "degraded" : "outage";
}

export function parseVersion(body: string): Version | undefined {
  try {
    const { commit, data_version } = JSON.parse(body) as { commit?: unknown; data_version?: unknown };
    if (typeof commit === "string" && commit && typeof data_version === "string" && data_version) return { commit, dataVersion: data_version };
  } catch { /* not JSON */ }
  return undefined;
}

interface Probed {
  result: Result;
  colo?: string;
  version?: Version;
}

export async function probe(target: Target, now: () => number = Date.now): Promise<Probed> {
  const started = now();
  let response: Response, body: ArrayBuffer;
  try {
    response = await fetch(target.url, {
      // Cloudflare would otherwise cache images from other hosts for this Worker.
      cache: "no-store",
      redirect: "manual",
      headers: { "User-Agent": "WineGIS-Status/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    body = await response.arrayBuffer();
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return { result: { id: target.id, status: "outage", reason: timeout ? `no answer in ${TIMEOUT_MS / 1000} s` : "connection failed" } };
  }
  const ms = Math.round(now() - started);
  const { headers, status: http } = response;
  const result: Result = { id: target.id, status: "operational", ms, http, bytes: body.byteLength, ttl: edgeTTL(headers.get("Cache-Control")) };
  const cache = cacheState(headers, target.component);
  if (cache) result.cache = cache;
  if (target.component === "tiles" && result.ttl! < MIN_EDGE_TTL) result.ttlWarning = true;

  const type = headers.get("Content-Type") ?? "";
  const version = target.id === "web-version" ? parseVersion(new TextDecoder().decode(body)) : undefined;
  if (http !== 200) result.reason = `HTTP ${http}`;
  else if (!body.byteLength) result.reason = "empty body";
  else if (!type.startsWith(target.type)) result.reason = `unexpected type ${type.slice(0, 60) || "none"}`;
  else if (target.id === "web-version" && !version) result.reason = "no commit or data_version";
  if (result.reason) result.status = "outage";
  else {
    result.status = judgeLatency(target.component, ms);
    if (result.status !== "operational") result.reason = `${ms} ms`;
  }
  const colo = target.component === "tiles" ? headers.get("CF-Ray")?.split("-")[1] : undefined;
  return { result, ...(colo ? { colo } : {}), ...(version ? { version } : {}) };
}

/** An outage when at least half of the targets are out, degraded when any target is not operational. */
export function componentStatus(statuses: Status[]): Status {
  const out = statuses.filter((s) => s === "outage").length;
  if (out && out * 2 >= statuses.length) return "outage";
  return statuses.every((s) => s === "operational") ? "operational" : "degraded";
}

/** Opens the connection to the static tiles' host, so that its handshake does not count as the first tiles' latency. */
async function warmUp(targets: Target[]): Promise<void> {
  const tile = targets.find((t) => t.component === "tiles");
  if (!tile) return;
  try {
    // Not a tile: that would put it in the edge cache just before its cache state is measured.
    const response = await fetch(`${new URL(tile.url).origin}/`, {
      method: "HEAD",
      cache: "no-store",
      redirect: "manual",
      headers: { "User-Agent": "WineGIS-Status/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel();
  } catch { /* the probes report a host that is down */ }
}

export async function probeAll(at: number, targets: Target[] = TARGETS, run: (t: Target) => Promise<Probed> = probe): Promise<Snapshot> {
  if (run === probe) await warmUp(targets);
  const probed: Probed[] = new Array(targets.length);
  let next = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < targets.length) {
      const i = next++;
      probed[i] = await run(targets[i]);
    }
  }));
  const colo = probed.find((p) => p.colo)?.colo;
  const version = probed.find((p) => p.version)?.version;
  return {
    at,
    ...(colo ? { colo } : {}),
    ...(version ? { version } : {}),
    components: Object.fromEntries(COMPONENTS.map((c) =>
      [c, componentStatus(probed.filter((_, i) => targets[i].component === c).map((p) => p.result.status))])) as Record<ComponentId, Status>,
    results: probed.map((p) => p.result),
  };
}

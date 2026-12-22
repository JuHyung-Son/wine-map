import { REGIONS, type RegionId } from "../regions";

export type Site =
  | { at: "loading" }
  | { at: "live"; name: string; region: RegionId; status: "template" | "custom" }
  | { at: "unavailable" }
  | { at: "failed" };

/** GET /api/onboarding/site/{slug} */
export async function readSite(response: Response): Promise<Site> {
  if (response.status === 404) return { at: "unavailable" };
  if (!response.ok) return { at: "failed" };
  const { name, region, status } = await response.json();
  if (status === "inactive") return { at: "unavailable" };
  return Object.hasOwn(REGIONS, region) ? { at: "live", name, region, status } : { at: "failed" };
}

export const fetchSite = (slug: string, signal: AbortSignal): Promise<Site> =>
  fetch("/api/onboarding/site/" + encodeURIComponent(slug), { signal }).then(readSite).catch(() => ({ at: "failed" }));

/** The setup badge is for the owner's preview, never for visitors or embeds. */
export function showsBadge(search: string, framed: boolean): boolean {
  const query = new URLSearchParams(search);
  return query.get("preview") === "1" && query.get("embed") !== "1" && !framed;
}

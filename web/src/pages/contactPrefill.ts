import { REGIONS, type RegionId } from "../regions";

export const CONTACT_KINDS = ["data", "suggest", "other", "visit"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

const KIND_SET = new Set<string>(CONTACT_KINDS);

/** Read a contact-page tag. Unknown kinds fall back to data. Unknown regions are dropped. */
export function contactPrefill(search: string): { kind: ContactKind; region: RegionId | "" } {
  const q = new URLSearchParams(search);
  const raw = q.get("kind") ?? "";
  const kind: ContactKind = KIND_SET.has(raw) ? (raw as ContactKind) : "data";
  const region = q.get("region") ?? "";
  return { kind, region: Object.hasOwn(REGIONS, region) ? (region as RegionId) : "" };
}

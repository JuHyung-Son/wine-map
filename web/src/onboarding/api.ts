import type { Locale } from "../locale";
import type { Plan } from "../pages/paddleCheckout";
import type { RegionId } from "../regions";

export const FIELDS = ["name", "slug", "region", "email", "domains", "website", "notes"] as const;
export type Field = (typeof FIELDS)[number];
export type FieldCode = "required" | "too_long" | "invalid" | "reserved" | "taken" | "unknown" | "too_many";
export type FieldErrors = Partial<Record<Field, FieldCode>>;

export type Details = {
  name: string; region: RegionId; domains: string[]; email: string; website: string; notes: string;
};
export type Saved = Details & { slug: string; plan: Plan | ""; status: "template" | "custom" | "inactive" };
export type Links = { slug: string; manage_token: string; emailed: boolean };

/** What the server can say about a setup or edit link. */
export type Answer =
  | { at: "setup"; plan: Plan | "" }
  | { at: "edit"; saved: Saved }
  | { at: "created"; links: Links }
  | { at: "invalid"; fields: FieldErrors }
  | { at: "pending" }
  | { at: "exists"; slug: string }
  | { at: "ended" }
  | { at: "missing" }
  | { at: "failed" };

/** Turns a response of /api/onboarding into an answer. */
export async function readAnswer(response: Response): Promise<Answer> {
  const body = await response.json();
  switch (response.status) {
    case 200: return body.mode === "setup" ? { at: "setup", plan: body.plan } : { at: "edit", saved: body };
    case 201: return { at: "created", links: body };
    case 202: return { at: "pending" };
    case 404: return { at: "missing" };
    case 410: return { at: "ended" };
  }
  if (body.error === "invalid" && body.fields) return { at: "invalid", fields: body.fields };
  if (body.error === "exists") return { at: "exists", slug: body.slug };
  if (body.error === "bad_txn") return { at: "missing" };
  return { at: "failed" };
}

const ask = (url: string, init?: RequestInit): Promise<Answer> =>
  fetch(url, init).then(readAnswer).catch(() => ({ at: "failed" }));

const send = (method: "POST" | "PUT", body: unknown) =>
  ask("/api/onboarding", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export type Key = { txn: string } | { token: string };

/** The answers to a GET, which creates nothing and sends no fields. */
export type Found = Exclude<Answer, { at: "invalid" | "created" }>;

export const lookUp = (key: Key, signal: AbortSignal) => ask("/api/onboarding?" + new URLSearchParams(key), { signal }) as Promise<Found>;
export const create = (body: Details & { txn: string; slug: string; lang: Locale }) => send("POST", body);
export const update = (body: Details & { token: string }) => send("PUT", body);

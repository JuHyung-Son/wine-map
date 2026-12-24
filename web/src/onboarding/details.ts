import { placeSlug } from "../deeplink";
import type { Locale } from "../locale";
import type { RegionId } from "../regions";
import type { Details, FieldErrors } from "./api";

export const SITE = "https://winegis.com";

/** The form as typed. `slug` is null until the customer edits the suggestion. */
export type Draft = Omit<Details, "region" | "domains"> & { region: RegionId | ""; domains: string; slug: string | null };

export const slugOf = (draft: Draft) => draft.slug ?? placeSlug(draft.name).slice(0, 40).replace(/-$/, "");

/** Hostnames from text split on commas, spaces or lines. Anything unreadable is kept for the server to reject. */
export function parseDomains(text: string): string[] {
  const hosts = text.split(/[\s,;]+/).filter(Boolean).map(entry => {
    try { return new URL(/^[a-z]+:\/\//i.test(entry) ? entry : "https://" + entry).hostname || entry; } catch { return entry; }
  });
  return [...new Set(hosts)];
}

/** The mistakes worth catching before a request. The server checks everything again. */
export function findErrors(draft: Draft): FieldErrors {
  const slug = slugOf(draft).trim();
  const errors: FieldErrors = {};
  if (!draft.name.trim()) errors.name = "required";
  if (!slug) errors.slug = "required";
  else if (slug.length < 3 || slug.length > 40 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.slug = "invalid";
  if (!draft.region) errors.region = "required";
  if (!draft.email.trim()) errors.email = "required";
  return errors;
}

export const liveURL = (slug: string) => `${SITE}/w/${slug}`;
export const previewPath = (slug: string, lang: Locale) => `/w/${slug}?preview=1${lang === "en" ? "" : `&lang=${lang}`}`;
export const editPath = (token: string, lang: Locale) =>
  "/business/onboarding?" + new URLSearchParams({ token, ...(lang !== "en" && { lang }) });

// The same entities as Go's html.EscapeString, so the page and the welcome email show one snippet.
const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&#34;", "'": "&#39;" };
export const embedSnippet = (slug: string, name: string) =>
  `<iframe src="${liveURL(slug)}?embed=1" title="${name.replace(/[&<>"']/g, c => entities[c])}" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`;

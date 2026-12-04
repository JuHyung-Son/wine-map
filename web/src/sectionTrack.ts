import type { SyntheticEvent } from "react";

/**
 * Section names sent as `content_section_open.section`. The first four
 * values (tour, history, classification, related_places) keep their meaning
 * since measurement v2; `sources` is the Champagne parcel sources section.
 * The others were added with the issue #3 instrumentation pass, so a count of
 * zero before that date means "not measured", not "never opened".
 */
export const SECTION_NAMES = [
  "tour", "history", "classification", "related_places", "sources",
  "lieu_sources", "priorat_sources", "origin_legal_text", "origin_sources",
  "region_terrain_note", "italy_units", "italy_sources", "italy_terms",
] as const;
export type SectionName = (typeof SECTION_NAMES)[number];

/**
 * `onToggle` for a `<details>`: reports only the opening, never the closing.
 * analytics.ts reads import.meta.env at load, which the build-time SEO renderer
 * (vite.config.ts -> seo.ts -> ItalyGuide) cannot do, so it loads on first use.
 */
export const trackSectionOpen = (section: SectionName) => (event: SyntheticEvent<HTMLDetailsElement>) => {
  if (event.currentTarget.open) void import("./analytics").then(({ track }) => track("content_section_open", { section }));
};

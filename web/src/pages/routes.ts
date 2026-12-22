/** Paths of the pages without the map (kept out of the page chunk). */
export type PageId = "about" | "guide" | "privacy" | "terms" | "refund" | "contact" | "releases";

export const PAGES: Record<string, PageId> = {
  "/releases": "releases",
  "/about": "about",
  "/guide": "guide",
  "/privacy": "privacy",
  "/terms": "terms",
  "/refund": "refund",
  "/contact": "contact",
};

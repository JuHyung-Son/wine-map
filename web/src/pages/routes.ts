/** Paths of the pages without the map (kept out of the page chunk). */
export type PageId = "about" | "guide" | "privacy" | "contact" | "releases";

export const PAGES: Record<string, PageId> = {
  "/releases": "releases",
  "/about": "about",
  "/guide": "guide",
  "/privacy": "privacy",
  "/contact": "contact",
};

/** Paths of the pages without the map (kept out of the page chunk). */
export type PageId = "about" | "guide" | "privacy" | "contact";

export const PAGES: Record<string, PageId> = {
  "/about": "about",
  "/guide": "guide",
  "/privacy": "privacy",
  "/contact": "contact",
};

/** Rhône categories are not Burgundy vineyard grades. */
export const RHONE_CATEGORIES: Record<string, { label: string; color: string }> = {
  regional: { label: "코트 뒤 론", color: "#c9b38c" },
  villages: { label: "빌라주", color: "#c58b59" },
  "named-villages": { label: "지명 빌라주", color: "#a75c3b" },
  cru: { label: "크뤼", color: "#803247" },
  other: { label: "기타 론 계곡 AOC", color: "#568274" },
  sweet: { label: "천연 감미 와인", color: "#976eaa" },
};

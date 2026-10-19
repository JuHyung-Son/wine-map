import { BURGUNDY_PALETTE } from "./map/cartography";
/** Rhône categories are not Burgundy vineyard grades. */
export const RHONE_CATEGORIES: Record<string, { label: string; color: string }> = {
  regional: { label: "코트 뒤 론", color: BURGUNDY_PALETTE.straw },
  villages: { label: "빌라주", color: BURGUNDY_PALETTE.ochre },
  "named-villages": { label: "지명 빌라주", color: BURGUNDY_PALETTE.clay },
  cru: { label: "크뤼", color: BURGUNDY_PALETTE.wine },
  other: { label: "기타 론 계곡 AOC", color: BURGUNDY_PALETTE.rose },
  sweet: { label: "천연 감미 와인", color: BURGUNDY_PALETTE.mutedWine },
};

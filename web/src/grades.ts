import { BURGUNDY_PALETTE } from "./map/cartography";
import type { Grade } from "./api";

export const GRADES: Grade[] = ["grand", "premier", "village", "regional"];

export const gradeLabel: Record<Grade, string> = {
  grand: "그랑 크뤼",
  premier: "프르미에 크뤼",
  village: "빌라주",
  regional: "레지오날",
};

/** Map colours: a wine palette from pale straw to deep burgundy. */
export const gradeColor: Record<Grade, string> = {
  regional: BURGUNDY_PALETTE.straw,
  village: BURGUNDY_PALETTE.ochre,
  premier: BURGUNDY_PALETTE.clay,
  grand: BURGUNDY_PALETTE.wine,
};

export const gradeIndex: Record<Grade, number> = {
  regional: 0,
  village: 1,
  premier: 2,
  grand: 3,
};

export const REGION_ORDER = [
  "chablis",
  "cote-nuits",
  "cote-beaune",
  "chalonnaise",
  "maconnais",
  "bourgogne",
];

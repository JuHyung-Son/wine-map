import type { Place, ProducerKind, WineColour, WineRef, WineRole, WineView } from "./api";

/** Korean labels and colours for producers and wines, shared by every region. */
export const COLOUR_KO: Record<WineColour, string> = { unknown: "색상 미확인", rouge: "레드", blanc: "화이트", rose: "로제" };
export const COLOUR_DOT: Record<WineColour, string> = { unknown: "#777777", rouge: "#8e1b2e", blanc: "#d9b84a", rose: "#e08a9a" };
export const ROLE_KO: Record<WineRole, string> = { grand_vin: "그랑 뱅", second: "세컨드 와인", third: "서드 와인" };
export const STYLE_KO: Record<string, string> = { sweet: "스위트", sparkling: "스파클링" };
export const KIND_KO: Record<ProducerKind, string> = { domaine: "도멘", chateau: "샤토", maison: "메종", winery: "와이너리" };
export const PRODUCER_COLOR = "#2f5d8a";

/** "레드 · 세컨드 와인" */
export function wineTags(w: Pick<WineRef, "colour" | "role" | "style">): string {
  return [COLOUR_KO[w.colour], w.style && STYLE_KO[w.style], w.role && ROLE_KO[w.role]].filter(Boolean).join(" · ");
}

/** The wine's places: its appellation, then the vineyards not equal to it. */
export function winePlaces(w: Pick<WineView, "appellation" | "vineyards">): Place[] {
  const out = w.appellation ? [w.appellation] : [];
  for (const v of w.vineyards ?? []) if (v.ref !== w.appellation?.ref) out.push(v);
  return out;
}

/** Places worth outlining on the map: named fields, not a whole commune or region. */
export function fieldPlaces(places: Place[]): Place[] {
  return places.filter((p) => (p.kind === "vineyard" && !!p.bbox) || p.kind === "lieudit" || p.kind === "champagne-lieu" || (p.kind === "climat" && (p.grade === "grand" || p.grade === "premier")));
}

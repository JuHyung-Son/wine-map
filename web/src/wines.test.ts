import { describe, expect, it } from "vitest";
import type { Place } from "./api";
import { fieldPlaces, winePlaces, wineTags } from "./wines";

const pl = (ref: string, grade?: string): Place => {
  const [kind, id] = ref.split(":") as [Place["kind"], string];
  return { ref, kind, id, name: id, grade, region: "burgundy" };
};

describe("wines", () => {
  it("lists the appellation once, then the other vineyards", () => {
    const w = { appellation: pl("climat:charmes-chambertin", "grand"), vineyards: [pl("climat:charmes-chambertin", "grand"), pl("climat:mazoyeres-chambertin", "grand")] };
    expect(winePlaces(w).map((p) => p.id)).toEqual(["charmes-chambertin", "mazoyeres-chambertin"]);
    expect(winePlaces({})).toEqual([]);
  });
  it("outlines fields, not communes", () => {
    const ps = [pl("climat:meursault", "village"), pl("lieudit:en-luraule", "village"), pl("climat:bonnes-mares", "grand"), pl("bx:bx-pauillac")];
    expect(fieldPlaces(ps).map((p) => p.id)).toEqual(["en-luraule", "bonnes-mares"]);
  });
  it("highlights only located vineyard catalog entries", () => {
    const located = {...pl("vineyard:named-located"), bbox: [-4,41,-3.99,41.01] as [number,number,number,number]};
    expect(fieldPlaces([located, pl("vineyard:named-unlocated")])).toEqual([located]);
  });
  it("tags colour, style and role", () => {
    expect(wineTags({ colour: "rouge", role: "second" })).toBe("레드 · 세컨드 와인");
    expect(wineTags({ colour: "blanc", style: "sweet" })).toBe("화이트 · 스위트");
  });
});

import { afterEach, expect, it } from "vitest";
import { setLocale, translate } from "./locale";
import producers from "../../content/producers.json";
import owners from "../../content/owners.json";
import stories from "../../content/etymology.json";
import report from "../../docs/burgundy-enrichment-2026-11-06.json";

const catalog = producers as { id: string; wines: { id: string; appellation?: string; source_url?: string; source_type?: string }[] }[];

afterEach(() => setLocale("ko"));
it("retains evidence and exact targets for the Burgundy enrichment", () => {
  for (const entry of report.added_wines) {
    const producer = catalog.find(p => p.id === entry.producer_id);
    const wine = producer?.wines.find(w => w.id === entry.id);
    expect(wine).toMatchObject({ appellation: entry.appellation, source_url: entry.source_url, source_type: "official" });
  }
  for (const entry of report.locations) {
    const producer = catalog.find(p => p.id === entry.producer_id);
    expect(producer).toMatchObject({ coord_src: "ban", coord_evidence: entry.source_url, lonlat: entry.result.geometry.coordinates });
  }
  for (const entry of report.link_updates) {
    expect(catalog.find(p => p.id === entry.producer_id)?.wines.find(w => w.id === entry.wine_id)?.appellation).toBe(entry.after);
  }
});
it("does not turn same-name wines into Grand Cru or infer legal owner counts", () => {
  expect(report.added_wines.find(w => w.name === "Ladoix Premier Cru Basses Mourottes")?.appellation).toBe("climat:ladoix-premier-cru-basses-mourottes");
  expect(report.added_wines.find(w => w.name === "Aloxe-Corton Premier Cru Les Moutottes")?.appellation).toBe("climat:aloxe-corton-premier-cru-les-moutottes");
  expect(catalog.find(p => p.id === "domaine-de-villaine")?.wines.find(w => w.id === "domaine-de-villaine-saint-aubin-1er-cru-les-perrieres")?.appellation).toBe("climat:saint-aubin-premier-cru-les-frionnes");
  for (const entry of report.owner_facts) {
    expect(owners.find(o => o.climat_id === entry.climat_id)).toMatchObject({ monopole: true, owners_count: null });
  }
});
it("translates every new story and evidence caveat into English and Japanese", () => {
  const notes = [...report.stories.map(s => {
    const actual = stories.find(x => x.climat_id === s.climat_id);
    expect(actual).toEqual(s);
    return s.text_ko;
  }), ...report.owner_facts.map(o => o.owners_note), ...report.added_wines.flatMap(w => "note" in w ? [w.note] : [])];
  for (const lang of ["fr", "it", "es", "en", "ja"] as const) {
    setLocale(lang);
    for (const note of notes) {
      expect(translate(note), note).not.toBe(note);
      expect(translate(note), note).not.toMatch(/[가-힣]/);
    }
  }
});

import { afterEach, expect, it } from "vitest";
import { setLocale, translate } from "../locale";
import ko from "../locales/ko.json";
import en from "../locales/en.json";
import ja from "../locales/ja.json";
import { RELEASES } from "./releaseNotes";

afterEach(() => setLocale("ko"));
it("keeps documented releases newest first with complete Korean, English and Japanese content", () => {
  expect(RELEASES.length).toBeGreaterThan(0);
  const dates = RELEASES.map(r => r.date);
  expect(dates).toEqual([...dates].sort().reverse());
  expect(new Set(dates).size).toBe(dates.length);
  for (const release of RELEASES) {
    expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(release.date).toISOString().slice(0, 10)).toBe(release.date);
    const evidence = import.meta.glob(["../../../docs/champagne-content/deployment-*.md", "../../../docs/releases/*.md"], { eager: true, query: "?raw", import: "default" });
    expect(evidence["../../../" + release.evidence]).toBeTruthy();
    expect(release.changes.length).toBeGreaterThan(0);
    for (const value of [release.title, ...release.changes]) {
      expect(ko).toHaveProperty(value);
      expect(en).toHaveProperty(value);
      expect(ja).toHaveProperty(value);
      for (const lang of ["fr", "it", "es", "en", "ja"] as const) {
        setLocale(lang);
        expect(translate(value)).not.toMatch(/[가-힣]/);
      }
    }
  }
});

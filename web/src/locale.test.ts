import { afterEach, describe, expect, it } from "vitest";
import { browserLanguage, LANGUAGES, nameAlias, preferredLocale, setLocale, translate } from "./locale";

const catalogs = import.meta.glob<Record<string, string>>("./locales/{fr,it,es,en,ja}.json", { eager: true, import: "default" });
afterEach(() => setLocale("ko"));
describe("languages", () => {
  it("uses only the original name in Latin-script languages and allows localized aliases in Korean and Japanese", () => {
    setLocale("ko");
    expect(nameAlias("Hermitage", "에르미타주")).toBe("에르미타주");
    for (const lang of ["fr", "it", "es", "en"] as const) {
      setLocale(lang);
      expect(nameAlias("Hermitage", "에르미타주")).toBeUndefined();
      expect(nameAlias("Pauillac", "포이약")).toBeUndefined();
      expect(nameAlias("Saint-Emilion", "생테밀리옹")).toBeUndefined();
    }
    setLocale("ja");
    expect(nameAlias("Hermitage", "에르미타주")).toBeUndefined();
    expect(nameAlias("Pauillac", "포이약")).toBe("ポイヤック");
  });
  it("prefers the saved language, then the browser language, then the country", () => {
    for (const country of ["KR", "JP", "US", "FR", ""]) {
      for (const saved of Object.keys(LANGUAGES)) expect(preferredLocale(saved, country, "es")).toBe(saved);
    }
    expect(preferredLocale(null, "KR")).toBe("ko");
    expect(preferredLocale(null, "JP")).toBe("ja");
    expect(preferredLocale(null, "US")).toBe("en");
    expect(preferredLocale(null, "FR")).toBe("en");
    expect(preferredLocale(null, "")).toBe("en");
    expect(preferredLocale("constructor", "JP")).toBe("ja");
    expect(preferredLocale(null, "ko-KR")).toBe("en"); // a language tag is not a country
    for (const lang of Object.keys(LANGUAGES)) expect(preferredLocale(null, "KR", lang)).toBe(lang);
    expect(preferredLocale(null, "US", "constructor")).toBe("en");
  });
  it("matches the first supported browser language, and none falls through to English", () => {
    expect(browserLanguage(["fr-CA", "en"])).toBe("fr");
    expect(browserLanguage(["de-DE", "it-IT", "en"])).toBe("it");
    expect(browserLanguage(["ES-419"])).toBe("es");
    expect(browserLanguage(["de", "constructor"])).toBe("");
    expect(preferredLocale(null, "DE", browserLanguage(["de"]))).toBe("en");
  });
  it("lists the languages in the display order", () => {
    expect(Object.entries(LANGUAGES)).toEqual([["fr", "Français"], ["it", "Italiano"], ["es", "Español"], ["en", "English"], ["ja", "日本語"], ["ko", "한국어"]]);
  });
  it("keeps names and patterns in Japanese", () => {
    setLocale("ja");
    expect(translate("Château Margaux")).toBe("Château Margaux");
    expect(translate("지도")).toBe("地図");
    expect(translate("Domaine A의 뀌베 12개가 등록되어 있습니다. 밭 이름을 함께 넣으면 해당 밭을 찾습니다.")).toContain("Domaine A");
  });
  it.each(["fr", "it", "es", "en", "ja"] as const)("looks up every message in %s", lang => {
    setLocale(lang);
    const catalog = catalogs[`./locales/${lang}.json`];
    for (const [key, value] of Object.entries(catalog)) if (!/\{\d+\}/.test(key)) expect(translate(key), key).toBe(value);
    expect(translate("Château Margaux")).toBe("Château Margaux");
  });
  it.each(["fr", "it", "es", "en", "ja"] as const)("covers all current Korean stories, provenance notes and owner caveats in %s", lang => {
    setLocale(lang);
    const keys=new Set(["text_ko", "title_ko", "year_label", "note", "owners_note", "doubt"]);
    function check(value: unknown, field = "") {
      if (Array.isArray(value)) value.forEach(v => check(v, field));
      else if (value && typeof value === "object") Object.entries(value).forEach(([k, v]) => check(v, k));
      else if (typeof value === "string" && keys.has(field) && /[가-힣]/.test(value)) expect(translate(value), value).not.toMatch(/[가-힣]/);
    }
    const files = import.meta.glob("../../content/{tour,history,villages,etymology,producers,owners}.json", { eager: true, import: "default" });
    expect(Object.keys(files)).toHaveLength(6);
    Object.values(files).forEach(v => check(v));
  });
  it("covers literal UI messages and the existing English notes in Korean", () => {
    const files = import.meta.glob("./{App,components/*,pages/*,map/*}.tsx", { eager: true, query: "?raw", import: "default" });
    for (const lang of ["fr", "it", "es", "en", "ja"] as const) {
      setLocale(lang);
      for (const source of Object.values(files)) {
        for (const match of String(source).matchAll(/translate\(("(?:[^"\\]|\\.)*")\)/g)) {
          const value = JSON.parse(match[1]) as string;
          expect(translate(value), `${lang}: ${value}`).not.toMatch(/[가-힣]/);
        }
      }
    }
    setLocale("ko");
    const content = import.meta.glob("../../content/{producers,owners}.json", { eager: true, import: "default" });
    function check(value: unknown, field = "") {
      if (Array.isArray(value)) value.forEach(v => check(v, field));
      else if (value && typeof value === "object") Object.entries(value).forEach(([k, v]) => check(v, k));
      else if (typeof value === "string" && value && ["note", "owners_note"].includes(field) && !/[가-힣]/.test(value)) expect(translate(value), value).toMatch(/[가-힣]/);
    }
    Object.values(content).forEach(v => check(v));
  });
  it("localizes producer search counts with the Korean counter suffix", () => {
    setLocale("en");
    expect(translate("와이너리 · 뀌베 11개 · Castiglione Falletto")).toBe("Winery · Cuvées: 11 · Castiglione Falletto");
    setLocale("ja");
    expect(translate("와이너리 · 뀌베 0개 · Oakville")).toBe("ワイナリー · キュヴェ数：0 · Oakville");
  });
  it("translates interpolated server explanations without changing their facts", () => {
    setLocale("en");
    expect(translate("Domaine A의 뀌베 12개가 등록되어 있습니다. 밭 이름을 함께 넣으면 해당 밭을 찾습니다.")).toBe("12 wines are registered for Domaine A. Add a vineyard name to find it.");
    expect(translate("마을 이름 뒤의 Montrachet는 이 마을 그랑 크뤼의 이름을 붙인 것입니다. 이 와인은 그랑 크뤼가 아니라 마을 등급입니다.")).toContain("Montrachet");
    expect(translate("Domaine A의 'Wine B'는 밭 3곳의 포도를 섞습니다(2차 자료 기준).")).toBe("Domaine A’s ‘Wine B’ blends grapes from 3 vineyards (source: Secondary source).");
    setLocale("ko");
    expect(translate("소유자 수")).toBe("소유자 수");
  });
});

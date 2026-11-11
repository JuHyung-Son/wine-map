import { afterEach, describe, expect, it } from "vitest";
import { LANGUAGES, nameAlias, preferredLocale, setLocale, translate } from "./locale";
import en from "./locales/en.json";
import ja from "./locales/ja.json";

afterEach(() => setLocale("ko"));
describe("languages", () => {
  it("uses only the original name in English and allows localized aliases in Korean and Japanese", () => {
    setLocale("ko");
    expect(nameAlias("Hermitage", "에르미타주")).toBe("에르미타주");
    setLocale("en");
    expect(nameAlias("Hermitage", "에르미타주")).toBeUndefined();
    expect(nameAlias("Pauillac", "포이약")).toBeUndefined();
    expect(nameAlias("Saint-Emilion", "생테밀리옹")).toBeUndefined();
    setLocale("ja");
    expect(nameAlias("Hermitage", "에르미타주")).toBeUndefined();
    expect(nameAlias("Pauillac", "포이약")).toBe("ポイヤック");
  });
  it("uses the country only when there is no saved language", () => {
    for (const country of ["KR", "JP", "US", "FR", ""]) {
      for (const saved of ["ko", "en", "ja"] as const) expect(preferredLocale(saved, country)).toBe(saved);
    }
    expect(preferredLocale(null, "KR")).toBe("ko");
    expect(preferredLocale(null, "JP")).toBe("ja");
    expect(preferredLocale(null, "US")).toBe("en");
    expect(preferredLocale(null, "FR")).toBe("en");
    expect(preferredLocale(null, "")).toBe("en");
    expect(preferredLocale("constructor", "JP")).toBe("ja");
    expect(preferredLocale(null, "ko-KR")).toBe("en"); // not a browser-language lookup
  });
  it("has Japanese for every message and preserves interpolation placeholders", () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
    setLocale("ja");
    for (const [key, value] of Object.entries(ja)) {
      expect(value.trim(), key).not.toBe("");
      expect(value, key).not.toMatch(/[가-힣]/);
      expect(value.match(/\{\d+\}/g)?.sort() ?? [], key).toEqual((en[key as keyof typeof en].match(/\{\d+\}/g) ?? []).sort());
      if (!/\{\d+\}/.test(key)) expect(translate(key), key).toBe(value);
    }
    expect(translate("Château Margaux")).toBe("Château Margaux");
    expect(translate("지도")).toBe("地図");
    expect(translate("Domaine A의 뀌베 12개가 등록되어 있습니다. 밭 이름을 함께 넣으면 해당 밭을 찾습니다.")).toContain("Domaine A");
  });
  it("has an English translation for every catalog entry, preserving proper names", () => {
    expect(Object.keys(LANGUAGES)).toEqual(["ko", "en", "ja"]);
    setLocale("en");
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim(), key).not.toBe("");
      expect(value, key).not.toMatch(/[가-힣]/);
      if (!/\{\d+\}/.test(key)) expect(translate(key), key).toBe(value);
    }
    expect(translate("Château Margaux")).toBe("Château Margaux");
  });
  it("covers all current Korean stories, provenance notes and owner caveats", () => {
    setLocale("en");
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
    setLocale("en");
    const files = import.meta.glob("./{App,components/*,pages/*,map/*}.tsx", { eager: true, query: "?raw", import: "default" });
    for (const source of Object.values(files)) {
      for (const match of String(source).matchAll(/translate\(("(?:[^"\\]|\\.)*")\)/g)) {
        const value = JSON.parse(match[1]) as string;
        expect(translate(value), value).not.toMatch(/[가-힣]/);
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

import { describe, expect, it } from "vitest";
import { LANGUAGES, type Locale } from "./locale";

/** Every catalog under locales/ has to match its English file: same fields, same placeholders, no leftover source text. */
type Json = string | number | boolean | Json[] | { [key: string]: Json };
const files = import.meta.glob<Json>("./locales/*.json", { eager: true, import: "default" });
const CATALOGS = ["", "regionGuides.", "entityGuides.", "legal."] as const;
const load = (catalog: string, lang: Locale) => {
  const file = files[`./locales/${catalog}${lang}.json`];
  expect(file, `${catalog}${lang}.json`).toBeDefined();
  return new Map(leaves(file));
};
/** Field path and value of every leaf, so a missing key, section, link or FAQ entry shows up by name. */
function leaves(value: Json, path: string[] = []): [string, Json][] {
  if (typeof value !== "object") return [[JSON.stringify(path), value]];
  return Object.entries(value).flatMap(([key, child]) => leaves(child as Json, [...path, key]));
}
const placeholders = (value: Json) => (String(value).match(/\{\d+\}/g) ?? []).sort();
const links = (value: Json) => (String(value).match(/https?:\/\/[^\s)\]]+|[\w.]+@[\w.]+\w/g) ?? []).sort();
const languages = Object.keys(LANGUAGES) as Locale[];

describe.each(CATALOGS)("%sjson", catalog => {
  const english = load(catalog, "en");
  it.each(["fr", "it", "es"] as const)("has every English field in %s", lang => {
    expect([...load(catalog, lang).keys()]).toEqual([...english.keys()]);
  });
  it.each(languages)("keeps placeholders, links and identifiers in %s", lang => {
    const failures: string[] = [];
    for (const [path, value] of load(catalog, lang)) {
      const text = String(value);
      if (!text.trim()) failures.push(`${path}: empty`);
      if (lang !== "ko" && /[가-힣]/.test(text)) failures.push(`${path}: Korean text`);
      if (!["ja", "ko"].includes(lang) && /[ぁ-ヿ]/.test(text)) failures.push(`${path}: Japanese text`);
      const source = english.get(path);
      // Korean and Japanese guides order some sections differently, so a shared path does not always mean the same field there.
      if (source === undefined || (["ja", "ko"].includes(lang) && catalog.endsWith("Guides."))) continue;
      if (placeholders(source).join() !== placeholders(value).join()) failures.push(`${path}: placeholders`);
      if (links(source).join() !== links(value).join()) failures.push(`${path}: links`);
      if (/"(kind|id|inline)"\]$/.test(path) && source !== value) failures.push(`${path}: identifier`);
    }
    expect(failures).toEqual([]);
  });
});

it("has every interface message in Japanese, and in Korean as the message itself or an entry", () => {
  const english = [...load("", "en").keys()];
  expect([...load("", "ja").keys()].sort()).toEqual([...english].sort());
  const korean = load("", "ko");
  expect(english.filter(path => !korean.has(path) && !/[가-힣]/.test(path))).toEqual([]);
});

it("keeps inline guide links in the paragraph that names them", () => {
  type Guide = { sections: { text: string; links?: { name: string; inline?: boolean }[] }[] };
  const failures: string[] = [];
  for (const lang of ["fr", "it", "es", "en"] as const) {
    const region = files[`./locales/regionGuides.${lang}.json`] as unknown as { regions: Record<string, Guide> };
    const entity = files[`./locales/entityGuides.${lang}.json`] as unknown as Record<string, Guide>;
    for (const [slug, guide] of Object.entries({ ...region.regions, ...entity })) for (const { text, links = [] } of guide.sections) {
      let offset = 0;
      for (const link of links.filter(l => l.inline)) {
        const at = text.indexOf(link.name, offset);
        if (at < 0) failures.push(`${lang} ${slug}: ${link.name}`);
        else offset = at + link.name.length;
      }
    }
  }
  expect(failures).toEqual([]);
});

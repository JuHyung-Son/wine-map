import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { getLocale, setLocale, type Locale } from "../locale";
import { BusinessPill } from "./BusinessPill";

const initial = getLocale();
afterEach(() => setLocale(initial));

const cases: [Locale, string, string][] = [
  ["fr", "Pour les domaines", "/fr/business"],
  ["it", "Per le cantine", "/it/business"],
  ["es", "Para bodegas", "/es/business"],
  ["en", "For Wineries", "/business"],
  ["ja", "ワイナリーの方へ", "/ja/business"],
  ["ko", "와이너리", "/ko/business"],
];
it.each(cases)("labels the map pill in %s", (locale, label, href) => {
  setLocale(locale);
  const html = renderToStaticMarkup(<BusinessPill />);
  expect(html).toContain(`>${label}</a>`);
  expect(html).toContain(`href="${href}"`);
});

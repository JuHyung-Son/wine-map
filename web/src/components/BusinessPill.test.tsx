import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { getLocale, setLocale, type Locale } from "../locale";
import { BusinessPill } from "./BusinessPill";

const initial = getLocale();
afterEach(() => setLocale(initial));

const cases: [Locale, boolean, string, string][] = [
  ["en", false, "For Wineries &amp; Importers", "/business"],
  ["en", true, "For Wineries", "/business"],
  ["ko", false, "와이너리 · 수입사", "/ko/business"],
  ["ko", true, "와이너리 · 수입사", "/ko/business"],
  ["fr", false, "Domaines et importateurs", "/business"],
  ["it", true, "Per cantine", "/business"],
  ["es", true, "Para bodegas", "/business"],
  ["ja", false, "ワイナリー・輸入元", "/business"],
  ["ja", true, "ワイナリー・輸入元", "/business"],
];
it.each(cases)("labels the map pill in %s (narrow: %s)", (locale, narrow, label, href) => {
  setLocale(locale);
  const html = renderToStaticMarkup(<BusinessPill narrow={narrow} />);
  expect(html).toContain(`>${label}</a>`);
  expect(html).toContain(`href="${href}"`);
});

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, expect, it } from "vitest";
import { getLocale, loadLocale, setLocale, type Locale } from "../locale";
import { BusinessPill } from "./BusinessPill";

const initial = getLocale();
beforeAll(async () => { await Promise.all([loadLocale("ko"), loadLocale("ja")]); });
afterEach(() => setLocale(initial));

const cases: [Locale, boolean, string, string][] = [
  ["en", false, "For Wineries &amp; Importers", "/business"],
  ["en", true, "For Wineries", "/business"],
  ["ko", false, "와이너리 · 수입사", "/ko/business"],
  ["ko", true, "와이너리 · 수입사", "/ko/business"],
  ["ja", false, "ワイナリー・輸入元", "/business"],
  ["ja", true, "ワイナリー・輸入元", "/business"],
];
it.each(cases)("labels the map pill in %s (narrow: %s)", (locale, narrow, label, href) => {
  setLocale(locale);
  const html = renderToStaticMarkup(<BusinessPill narrow={narrow} />);
  expect(html).toContain(`>${label}</a>`);
  expect(html).toContain(`href="${href}"`);
});

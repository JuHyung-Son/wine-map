import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { getLocale, LANGUAGES, setLocale, type Locale } from "../locale";
import { LanguageMenu, LanguageSwitcher } from "./LanguageSwitcher";

const initial = getLocale();
afterEach(() => setLocale(initial));

it("lists the languages in order in the drawer and on pages", () => {
  const html = renderToStaticMarkup(<LanguageSwitcher />);
  expect([...html.matchAll(/lang="(\w+)"/g)].map(m => m[1])).toEqual(["fr", "it", "es", "en", "ja", "ko"]);
});

it.each(Object.entries(LANGUAGES) as [Locale, string][])("shows only the current language on the closed map menu in %s", async (locale, name) => {
  await setLocale(locale);
  const html = renderToStaticMarkup(<LanguageMenu />);
  expect(html).toContain(`<span lang="${locale}">${name}</span>`);
  expect(html).toContain('aria-haspopup="menu"');
  expect(html).toContain('aria-expanded="false"');
  expect(html).not.toContain('role="menu"');
});

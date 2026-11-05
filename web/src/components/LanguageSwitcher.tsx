import { LANGUAGES, translate, setLocale, useLocale, type Locale } from "../locale";

export function LanguageSwitcher() {
  const locale = useLocale();
  return <nav className="language-switcher" aria-label={translate("언어 선택")}>
    {(Object.entries(LANGUAGES) as [Locale, string][]).map(([id, name]) =>
      <button key={id} lang={id} aria-pressed={id === locale} onClick={() => setLocale(id)}>{name}</button>)}
  </nav>;
}

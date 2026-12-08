import { LANGUAGES, text, translate, useLocale } from "../locale";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { useEffect, useState } from "react";
import { BRAND, fullTitle } from "../brand";
import { Footer } from "../components/Footer";
import { api } from "../api";
import type { PageId } from "./routes";
import { META } from "./meta";
import { GUIDE_LANGUAGES, INFO_PAGES, infoPath, type InfoPage } from "./regionGuides";
import { Releases } from "./Releases";
import { About, Guide } from "./InfoContent";
import { Privacy } from "./Privacy";
import { Contact } from "./Contact";

export type { PageId };

/** Separate pages (no map): guide, about, privacy, contact. */
export function Page({ id }: { id: PageId }) {
  const locale = useLocale();
  const [built, setBuilt] = useState<string>();
  useEffect(() => {
    const [title, desc] = META[id];
    document.title = fullTitle(title);
    document.documentElement.lang = locale;
    document.querySelector('meta[name="description"]')?.setAttribute("content", translate(desc));
    document.documentElement.classList.add("page-mode");
    return () => document.documentElement.classList.remove("page-mode");
  }, [id, locale]);
  useEffect(() => {
    api.index().then((i) => setBuilt(i.built)).catch(() => {});
  }, []);
  // anchors (/about#sources) after the content has rendered
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <div className="page">
      <header className="page-top">
        <a className="brand" href="/">
          <img className="mark" src="/brand/winegis-mark.svg" width="32" height="32" alt="" aria-hidden="true" />
          {text(BRAND.name)}
          <span className="brand-tag">{text(BRAND.tagline)}</span>
        </a>
        <nav aria-label={translate("페이지")}>
          <a href="/">{translate("지도")}</a>
          {text((["guide", "about", "releases", "contact"] as PageId[]).map((p) => (
            <a key={p} href={infoPath(locale, p as InfoPage)} aria-current={p === id ? "page" : undefined}>
              {text(META[p][0].replace("사용 ", ""))}
            </a>
          )))}
        </nav>
        {(INFO_PAGES as readonly string[]).includes(id) ? (
          <nav aria-label={translate("언어 선택")}>
            {GUIDE_LANGUAGES.map((l) => (
              <a key={l} href={infoPath(l, id as InfoPage) + (typeof location !== "undefined" ? location.search : "")} hrefLang={l} lang={l} aria-current={locale === l ? "page" : undefined}>{LANGUAGES[l]}</a>
            ))}
          </nav>
        ) : <LanguageSwitcher />}
      </header>
      <main className="page-body">
        {text(id === "releases" && <Releases />)}
        {text(id === "about" && <About />)}
        {text(id === "guide" && <Guide />)}
        {text(id === "privacy" && <Privacy />)}
        {text(id === "contact" && <Contact />)}
      </main>
      <Footer built={built} />
    </div>
  );
}

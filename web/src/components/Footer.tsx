import { useEffect, useState } from "react";
import { text, translate, useLocale, type Locale } from "../locale";
import { countries } from "./drawerCountries";
import { BRAND, businessHref } from "../brand";
import { LISTED_REGION_GUIDES, guidePath, infoPath } from "../pages/regionGuides";

interface Props {
  /** data build date from /api/climats */
  built?: string;
  /** the drawer's narrow version */
  compact?: boolean;
}

/** Info pages use infoPath: English at the unprefixed path, other languages at /{lang}/…. */
const NAV: {href: (lang: Locale) => string; label: string}[] = [
  {href: lang => infoPath(lang, "releases"), label: "업데이트 내역"},
  {href: lang => infoPath(lang, "guide"), label: "가이드"},
  {href: lang => infoPath(lang, "about"), label: "소개"},
  {href: lang => infoPath(lang, "contact"), label: "문의"},
  {href: lang => infoPath(lang, "privacy"), label: "개인정보처리방침"},
  {href: lang => infoPath(lang, "terms"), label: "이용약관"},
  {href: lang => infoPath(lang, "refund"), label: "환불 정책"},
];

/** Service footer: identity, links, data credits and the disclaimer. */
export function Footer({ built, compact }: Props) {
  const locale = useLocale();
  const [commit, setCommit] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/version", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(version => { if (typeof version?.commit === "string") setCommit(version.commit); })
      .catch(() => {}); // Build identification must not interrupt map navigation.
    return () => controller.abort();
  }, []);
  return (
    <footer className={`site-foot${compact ? " compact" : ""}`}>
      <p className="site-foot-id">
        <b>{text(BRAND.name)}</b> · {text(BRAND.made)}
      </p>
      <nav aria-label={translate("서비스 안내")}>
        {text(NAV.map(({href, label}) => (
          <a key={label} href={href(locale)}>
            {text(label)}
          </a>
        )))}
        <a href={businessHref(locale)}>{translate("비즈니스")}</a>
        {compact ? (
          <details className="drawer-guides">
            <summary>{translate("산지 가이드")}</summary>
            {countries.map(({label, regions}) => (
              <section key={label}>
                <h3>{translate(label)}</h3>
                {regions.map(r => {
                  const guide = LISTED_REGION_GUIDES.find(g => g.region === r.id);
                  return guide && <a key={r.id} href={guidePath(locale, guide.slug)}>{translate(guide.label)}</a>;
                })}
              </section>
            ))}
          </details>
        ) : LISTED_REGION_GUIDES.map(g => <a key={g.slug} href={guidePath(locale,g.slug)}>{translate(g.label)}</a>)}
        <a href={`${infoPath(locale, "about")}#sources`}>{translate("데이터 출처")}</a>
      </nav>
      <p>{translate(" 데이터: INAO · IGN Géoplateforme · Etalab · BRGM · BAN (Licence Ouverte 2.0) · Wikidata (CC0) · 좌표 일부 © OpenStreetMap contributors (ODbL) ")}</p>
      <p>{translate("지도의 경계·등급·글은 학습용 참고 정보이며 법적 효력이 없습니다. 공식 경계는 INAO 도면을 따릅니다.")}</p>
      <p>
        © {text(BRAND.year)} {text(BRAND.name)}
        {text(built ? ` · 데이터 ${built.slice(0, 10)}` : "")}
      </p>
      {commit && <p><a href="/api/version">{translate("빌드")} <code>{commit.slice(0, 12)}</code></a></p>}
    </footer>
  );
}

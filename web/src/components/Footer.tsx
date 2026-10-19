import { useEffect, useState } from "react";
import { text, translate, useLocale } from "../locale";
import { BRAND } from "../brand";

interface Props {
  /** data build date from /api/climats */
  built?: string;
  /** the drawer's narrow version */
  compact?: boolean;
}

export const NAV: [string, string][] = [
  ["/releases", "업데이트 내역"],
  ["/guide", "가이드"],
  ["/about", "소개"],
  ["/contact", "문의"],
  ["/privacy", "개인정보처리방침"],
];

/** Service footer: identity, links, data credits and the disclaimer. */
export function Footer({ built, compact }: Props) {
  useLocale();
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
        {text(NAV.map(([href, label]) => (
          <a key={href} href={href}>
            {text(label)}
          </a>
        )))}
        <a href="/about#sources">{translate("데이터 출처")}</a>
      </nav>
      <p>{translate(" 데이터: INAO · IGN Géoplateforme · Etalab · BRGM · BAN (Licence Ouverte 2.0) · Wikidata (CC0) · 샤토 좌표 일부 © OpenStreetMap contributors (ODbL) ")}</p>
      <p>{translate("지도의 경계·등급·글은 학습용 참고 정보이며 법적 효력이 없습니다. 공식 경계는 INAO 도면을 따릅니다.")}</p>
      <p>
        © {text(BRAND.year)} {text(BRAND.name)}
        {text(built ? ` · 데이터 ${built.slice(0, 10)}` : "")}
      </p>
      {commit && <p><a href="/api/version">{translate("빌드")} <code>{commit.slice(0, 12)}</code></a></p>}
    </footer>
  );
}

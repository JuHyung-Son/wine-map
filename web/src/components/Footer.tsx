import { BRAND } from "../brand";

interface Props {
  /** data build date from /api/climats */
  built?: string;
  /** the drawer's narrow version */
  compact?: boolean;
}

export const NAV: [string, string][] = [
  ["/guide", "가이드"],
  ["/about", "소개"],
  ["/contact", "문의"],
  ["/privacy", "개인정보처리방침"],
];

/** Service footer: identity, links, data credits and the disclaimer. */
export function Footer({ built, compact }: Props) {
  return (
    <footer className={`site-foot${compact ? " compact" : ""}`}>
      <p className="site-foot-id">
        <b>{BRAND.name}</b> · {BRAND.made}
      </p>
      <nav aria-label="서비스 안내">
        {NAV.map(([href, label]) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
        <a href="/about#sources">데이터 출처</a>
      </nav>
      <p>
        데이터: INAO · IGN Géoplateforme · Etalab · BRGM · BAN (Licence Ouverte 2.0) · Wikidata (CC0) · 샤토 좌표 일부 © OpenStreetMap contributors (ODbL)
      </p>
      <p>지도의 경계·등급·글은 학습용 참고 정보이며 법적 효력이 없습니다. 공식 경계는 INAO 도면을 따릅니다.</p>
      <p>
        © {BRAND.year} {BRAND.name}
        {built ? ` · 데이터 ${built.slice(0, 10)}` : ""}
      </p>
    </footer>
  );
}

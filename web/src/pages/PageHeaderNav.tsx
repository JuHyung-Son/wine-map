import { translate, useLocale } from "../locale";
import { infoPath, type InfoPage } from "./regionGuides";
import { businessHref } from "../brand";

const LINKS: { id: InfoPage | "map" | "business"; label: string }[] = [
  { id: "map", label: "지도" },
  { id: "guide", label: "가이드" },
  { id: "business", label: "For business" },
  { id: "about", label: "소개" },
  { id: "releases", label: "업데이트 내역" },
  { id: "contact", label: "문의" },
];

/** The one header nav of every info page and region guide. */
export function PageHeaderNav({ current, mapHref }: { current?: InfoPage; mapHref?: string }) {
  const lang = useLocale();
  return (
    <nav aria-label={translate("페이지")}>
      {LINKS.map(({ id, label }) => {
        if (id === "map") return <a key={id} href={mapHref ?? `/?lang=${lang}`}>{translate(label)}</a>;
        if (id === "business") return <a key={id} href={businessHref(lang)} lang="en">{label}</a>;
        return <a key={id} href={infoPath(lang, id)} aria-current={id === current ? "page" : undefined}>{translate(label)}</a>;
      })}
    </nav>
  );
}

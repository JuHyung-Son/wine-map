import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { pageHTML } from "../../seo";
import { getLocale, setLocale } from "../locale";
import { Page } from "./Pages";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const original = getLocale();

afterEach(() => setLocale(original, false));

const expected = {
  en: {
    nav: "Pages", about: "/about", privacy: "/privacy", guide: "/en/regions/burgundy", guideMap: "/?lang=en&region=burgundy",
    links: [
      ["Map", "/?lang=en"], ["Guide", "/guide"], ["For business", "/business"],
      ["About", "/about"], ["Release notes", "/releases"], ["Contact", "/contact"],
    ],
  },
  ko: {
    nav: "페이지", about: "/ko/about", privacy: "/ko/privacy", guide: "/ko/regions/burgundy", guideMap: "/?lang=ko&region=burgundy",
    links: [
      ["지도", "/?lang=ko"], ["가이드", "/ko/guide"], ["비즈니스", "/ko/business"],
      ["소개", "/ko/about"], ["업데이트 내역", "/ko/releases"], ["문의", "/ko/contact"],
    ],
  },
  fr: {
    nav: "Pages", about: "/fr/about", privacy: "/fr/privacy", guide: "/fr/regions/burgundy", guideMap: "/?lang=fr&region=burgundy",
    links: [
      ["Carte", "/?lang=fr"], ["Guide", "/fr/guide"], ["Professionnels", "/fr/business"],
      ["À propos", "/fr/about"], ["Nouveautés", "/fr/releases"], ["Contact", "/fr/contact"],
    ],
  },
  it: {
    nav: "Pagine", about: "/it/about", privacy: "/it/privacy", guide: "/it/regions/burgundy", guideMap: "/?lang=it&region=burgundy",
    links: [
      ["Mappa", "/?lang=it"], ["Guida", "/it/guide"], ["Per le aziende", "/it/business"],
      ["Informazioni", "/it/about"], ["Novità", "/it/releases"], ["Contatti", "/it/contact"],
    ],
  },
  es: {
    nav: "Páginas", about: "/es/about", privacy: "/es/privacy", guide: "/es/regions/burgundy", guideMap: "/?lang=es&region=burgundy",
    links: [
      ["Mapa", "/?lang=es"], ["Guía", "/es/guide"], ["Para empresas", "/es/business"],
      ["Acerca de", "/es/about"], ["Novedades", "/es/releases"], ["Contacto", "/es/contact"],
    ],
  },
  ja: {
    nav: "ページ", about: "/ja/about", privacy: "/ja/privacy", guide: "/ja/regions/burgundy", guideMap: "/?lang=ja&region=burgundy",
    links: [
      ["地図", "/?lang=ja"], ["ガイド", "/ja/guide"], ["法人向け", "/ja/business"],
      ["このアプリについて", "/ja/about"], ["リリースノート", "/ja/releases"], ["連絡先", "/ja/contact"],
    ],
  },
} as const;

function headerNav(html: string, label: string) {
  const header = html.match(/<header class="page-top">(.*?)<\/header>/s)![1];
  const navs = [...header.matchAll(/<nav aria-label="([^"]+)">(.*?)<\/nav>/gs)].filter(([, name]) => name === label);
  expect(navs).toHaveLength(1);
  const anchors = [...navs[0][2].matchAll(/<a ([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, text]) => ({
    text, href: attributes.match(/href="([^"]*)"/)![1].replaceAll("&amp;", "&"), current: attributes.includes('aria-current="page"'),
  }));
  return { links: anchors.map(a => [a.text, a.href]), current: anchors.filter(a => a.current).map(a => a.text) };
}

describe.each(["fr", "it", "es", "en", "ja", "ko"] as const)("page header nav in %s", lang => {
  const { nav, about, privacy, guide, guideMap, links } = expected[lang];

  it("is the same on the static page and the app page", async () => {
    const onAbout = { links, current: [links[3][0]] };
    expect(headerNav(pageHTML(shell, about), nav)).toEqual(onAbout);
    await setLocale(lang, false);
    expect(headerNav(renderToString(<Page id="about" />), nav)).toEqual(onAbout);
  });

  it("marks Guide on a region guide and opens the map on that region", () => {
    expect(headerNav(pageHTML(shell, guide), nav)).toEqual({
      links: [[links[0][0], guideMap], ...links.slice(1)], current: [links[1][0]],
    });
  });

  it("marks nothing on the privacy page", () => {
    expect(headerNav(pageHTML(shell, privacy), nav)).toEqual({ links, current: [] });
  });
});

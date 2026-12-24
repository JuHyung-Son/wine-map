import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { pageHTML, sitemapXML } from "../../seo";
import { Footer } from "../components/Footer";
import { getLocale, setLocale } from "../locale";

const original = getLocale();
afterEach(() => setLocale(original, false));

const origin = "https://winegis.com";
const shell = '<html><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const LANGS = ["fr", "it", "es", "en", "ja", "ko"] as const;
type Lang = (typeof LANGS)[number];
const url = (lang: Lang, id: string) => (lang === "en" ? `/${id}` : `/${lang}/${id}`);
const mainOf = (path: string) => pageHTML(shell, path).match(/<main\b[^>]*>(.*?)<\/main>/s)![1];
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const footerOf = (html: string) => html.match(/<footer\b[^>]*>(.*?)<\/footer>/s)![1];
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]);
const policies = (lang: Lang) => ["privacy", "terms", "refund"].map((id) => url(lang, id));

const titles = {
  terms: { fr: "Conditions d’utilisation", it: "Termini di servizio", es: "Condiciones del servicio", en: "Terms of Service", ko: "이용약관", ja: "利用規約" },
  refund: { fr: "Politique de remboursement", it: "Politica di rimborso", es: "Política de reembolso", en: "Refund Policy", ko: "환불 정책", ja: "返金ポリシー" },
};
const operator = { fr: ["Damgang", "Juhyung Son"], it: ["Damgang", "Juhyung Son"], es: ["Damgang", "Juhyung Son"], en: ["Damgang", "Juhyung Son"], ko: ["담강", "손주형"], ja: ["Damgang", "Juhyung Son"] };

describe.each(["terms", "refund"] as const)("%s", (id) => {
  it.each(LANGS)("is an indexable page with its own metadata in %s", (lang) => {
    const path = url(lang, id);
    const html = pageHTML(shell, path);
    expect(html).toContain(`<html lang="${lang}"`);
    expect(html).toContain(`<title>${titles[id][lang]} · WineGIS</title>`);
    expect(html).toContain(`<h1>${titles[id][lang]}</h1>`);
    expect(html).toMatch(/<meta name="description" content="[^"]+"/);
    expect(html).toContain(`<link rel="canonical" href="${origin}${path}" />`);
    for (const other of LANGS) expect(html).toContain(`hreflang="${other}" href="${origin}${url(other, id)}"`);
    expect(html).toContain(`hreflang="x-default" href="${origin}${url("en", id)}"`);
    expect(sitemapXML()).toContain(`<loc>${origin}${path}</loc>`);
  });

  it.each(LANGS)("renders inline links and stays in its language in %s", (lang) => {
    const main = mainOf(url(lang, id));
    expect(main).not.toContain("](");
    expect(main).toContain('href="mailto:support@winegis.com"');
    if (lang !== "ko") expect(textOf(main)).not.toMatch(/[가-힣]/);
    for (const href of hrefs(main).filter(href => href.startsWith("/"))) expect(href, href).toMatch(lang === "en" ? /^\/(?!(fr|it|es|ja|ko)\/)/ : new RegExp(`^/${lang}/`));
  });

  it("has the same sections in every language", () => {
    const counts = LANGS.map((lang) => mainOf(url(lang, id)).match(/<h2>/g)!.length);
    expect(new Set(counts).size).toBe(1);
  });
});

it.each(LANGS)("terms name the operator, Paddle's role and the support address in %s", (lang) => {
  const text = textOf(mainOf(url(lang, "terms")));
  for (const fact of [...operator[lang], "Paddle.com", "Merchant of Record", "support@winegis.com"]) expect(text).toContain(fact);
});

it.each(LANGS)("the refund policy states the 14-day window in %s", (lang) => {
  expect(textOf(mainOf(url(lang, "refund")))).toMatch({ fr: /14 jours/, it: /14 giorni/, es: /14 días/, en: /14 days/, ja: /14日/, ko: /14일/ }[lang]);
});

it.each([
  ...LANGS.map((lang): [Lang, string] => [lang, url(lang, "business")]),
  ...LANGS.flatMap((lang): [Lang, string][] => [[lang, url(lang, "about")], [lang, `/${lang}/regions/burgundy`]]),
] as const)("links all three policies in %s from the footer of %s", (lang, path) => {
  expect(hrefs(footerOf(pageHTML(shell, path)))).toEqual(expect.arrayContaining(policies(lang)));
});

it.each(LANGS)("links all three policies from the app footer in %s", async (lang) => {
  await setLocale(lang, false);
  expect(hrefs(renderToStaticMarkup(createElement(Footer, {})))).toEqual(expect.arrayContaining(policies(lang)));
});

it("links all three policies from the homepage HTML that crawlers read", () => {
  expect(hrefs(pageHTML(shell, "/"))).toEqual(expect.arrayContaining(policies("en")));
});

/** Text and attributes a reader meets, one entry per element. */
const stringsOf = (html: string) => {
  const page = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "").replace(/<a [^>]*hrefLang=[^>]*>[^<]*<\/a>/g, "");
  return [...page.matchAll(/>([^<]+)</g), ...page.matchAll(/(?:aria-label|title|alt|placeholder)="([^"]+)"/g)].map(match => match[1].trim()).filter(Boolean);
};

describe.each(["terms", "refund", "privacy", "about", "guide", "contact", "releases"])("%s in every language", (id) => {
  it.each(LANGS)("lists the six languages in order and leaves nothing untranslated in %s", (lang) => {
    const html = pageHTML(shell, url(lang, id));
    const header = html.match(/<header class="page-top">(.*?)<\/header>/s)![1];
    expect([...header.matchAll(/hrefLang="(\w+)"[^>]*>([^<]+)</g)].map(match => match.slice(1))).toEqual([
      ["fr", "Français"], ["it", "Italiano"], ["es", "Español"], ["en", "English"], ["ja", "日本語"], ["ko", "한국어"],
    ]);
    const strings = stringsOf(html);
    if (lang !== "ko") expect(strings.filter(value => /[가-힣]/.test(value))).toEqual([]);
    if (lang === "en") return;
    // English phrases, told by their function words. Only names of data sources may stay.
    const english = new Set(stringsOf(pageHTML(shell, url("en", id))));
    expect(strings.filter(value => english.has(value) && /\b(the|for|of|is|are|to|your|terms|domain)\b/i.test(value))).toEqual(
      id === "about" ? ["California Department of Water Resources · Statewide Crop Mapping 2023 · Land IQ", "Geographical Indications of Australia, © Wine Australia", "USGS The National Map / USDA NAIP",
        "Geological Survey of South Australia · SARIG SA Geology 1:100,000"] : []);
  });
});

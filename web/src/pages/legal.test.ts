import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, afterEach, describe, expect, it } from "vitest";
import { pageHTML, sitemapXML } from "../../seo";
import { Footer } from "../components/Footer";
import { getLocale, loadLocale, setLocale } from "../locale";

const original = getLocale();
beforeAll(async () => { await Promise.all([loadLocale("ko"), loadLocale("ja")]); });
afterEach(() => setLocale(original, false));

const origin = "https://winegis.com";
const shell = '<html><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const LANGS = ["en", "ko", "ja"] as const;
type Lang = (typeof LANGS)[number];
const url = (lang: Lang, id: string) => (lang === "en" ? `/${id}` : `/${lang}/${id}`);
const mainOf = (path: string) => pageHTML(shell, path).match(/<main\b[^>]*>(.*?)<\/main>/s)![1];
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const footerOf = (html: string) => html.match(/<footer\b[^>]*>(.*?)<\/footer>/s)![1];
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((match) => match[1]);
const policies = (lang: Lang) => ["privacy", "terms", "refund"].map((id) => url(lang, id));

const titles = {
  terms: { en: "Terms of Service", ko: "이용약관", ja: "利用規約" },
  refund: { en: "Refund Policy", ko: "환불 정책", ja: "返金ポリシー" },
};
const operator = { en: ["Damgang", "Juhyung Son"], ko: ["담강", "손주형"], ja: ["Damgang", "Juhyung Son"] };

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
  expect(textOf(mainOf(url(lang, "refund")))).toMatch({ en: /14 days/, ko: /14일/, ja: /14日/ }[lang]);
});

it.each([
  ["en", "/business"], ["ko", "/ko/business"],
  ["en", "/about"], ["ko", "/ko/about"], ["ja", "/ja/about"],
  ["en", "/en/regions/burgundy"], ["ko", "/ko/regions/burgundy"], ["ja", "/ja/regions/burgundy"],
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

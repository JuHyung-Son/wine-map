import { expect, it } from "vitest";
import { businessStructuredData, pageHTML, SITEMAP_PATHS, sitemapXML } from "../../seo";
import winery from "../../w/demo.html?raw";
import { BUSINESS_PAGES } from "../brand";
import { LANGUAGES, type Locale } from "../locale";
import { previewPath } from "./Business";
import copies from "./businessCopy.json";
import { businessInquiry, fields, planOptions } from "./businessInquiry";

const shell = '<html><head></head><body><div id="root"></div></body></html>';
const html = pageHTML(shell, "/business");
const ko = pageHTML(shell, "/ko/business");
const copy = copies.en;
const jsonLd = (page: string) => JSON.parse(page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);

it("publishes the English preview page and pricing without draft notes", () => {
  expect(SITEMAP_PATHS).toContain("/business");
  expect(html).toContain('<link rel="canonical" href="https://winegis.com/business"');
  expect(html).toContain("<title>3D Vineyard Maps for Wineries · WineGIS</title>");
  expect(html).toContain('name="description" content="Interactive 3D vineyard maps for your winery website and tasting room iPad. Free verified winery listing, or paid plans from $39/mo with $0 setup."');
  expect(html).toContain("<h1>Show buyers the land behind your wine in 3D</h1>");
  for (const price of [39, 79]) {
    expect(html).toContain(`$${price} / month`);
    expect(html).toContain(`$${price}0 / year`);
  }
  expect(html.match(/<dt>Setup fee<\/dt><dd>\$0<\/dd>/g)).toHaveLength(1); // The free card only.
  expect(html.match(/<dt>Best for<\/dt>/g)).toHaveLength(2);
  expect(html).not.toContain("[need:");
  expect(html.match(/<(input|select|textarea)\b/g)).toHaveLength(9);
  expect(html.match(/ required=/g)).toHaveLength(4);
});

it("shows the proof strip, device previews, terrain views and spreadsheet workflow", () => {
  const text = html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&");
  expect(text).toContain("One 3D map, built for the screen in front of your buyer");
  expect(text).toContain("Opens straight in the browser with no app install and no login wall.");
  expect(text).toContain("Map UX built for wine terrain");
  expect(text).toContain("Update your map from a spreadsheet");
  expect(copy.proof.map(([title]) => title)).toEqual([
    "5 Countries · 33 Regions", "3,828+ Producer Pins", "$0 Setup Fee", "1-Line Embed",
  ]);
  expect(copy.places.map(([title]) => title)).toEqual(["Your website", "Tasting room iPad"]);
  expect(copy.terrain.map(([title]) => title)).toEqual(["Satellite & boundaries", "Atlas terrain relief", "3D sunlight, profiles & PNG"]);
  expect(copy.steps.map(([title]) => title)).toEqual(["1. Share pins or KML", "2. Review private preview", "3. Embed and self-update"]);
  for (const [title, caption] of [...copy.proof, ...copy.places, ...copy.terrain, ...copy.steps]) {
    expect(text).toContain(title);
    expect(text).toContain(caption);
  }
  const images = html.match(/<img [^>]*src="\/images\/business\/[^"]+\.webp"[^>]*>/g)!;
  expect(images).toHaveLength(5);
  for (const image of images) expect(image).toContain('loading="lazy"');
});

it("shows the winery demo as the only live preview", () => {
  expect(html.match(/<iframe /g)).toHaveLength(1);
  expect(html).toContain('src="/w/demo?embed=1"');
  expect(html).toContain('href="/w/demo"');
  expect(html).toContain('Domaine Valclair · Sample Winery');
  expect(html).not.toMatch(/singlefile/i);
  expect(html).not.toContain('role="tab"');
});

it("links the preview to its own unindexed page", () => {
  expect(previewPath).toBe("/w/demo");
  expect(winery).toContain(copy.preview[2]);
  expect(winery).toContain('name="robots" content="noindex, nofollow"');
  expect(SITEMAP_PATHS).not.toContain(previewPath);
});

it.each(Object.keys(LANGUAGES) as Locale[])("addresses wineries only in %s", lang => {
  const page = pageHTML(shell, lang === "en" ? "/business" : `/${lang}/business`);
  expect(page).not.toMatch(/importer|importat|importad|importaci|importazi|portfolio|portefeuille|portafogli|catálogo|輸入|インポーター|ポートフォリオ|수입사|포트폴리오|\/p\//i);
});

it.each(Object.keys(LANGUAGES) as Locale[])("lists the free card, three plans and the region quote in %s", lang => {
  const page = pageHTML(shell, lang === "en" ? "/business" : `/${lang}/business`), { free, region } = copies[lang];
  expect([...page.matchAll(/<article.*?<h3>(.*?)<\/h3>/gs)].map(([, name]) => name)).toEqual(["Winery Free", "Winery Standard", "Winery Pro"]);
  const banner = page.match(/<div class="business-region">.*?<\/a><\/div><\/div>/s)![0];
  for (const value of ["Region / Trade Event", ...Object.values(region)]) expect(banner).toContain(value);
  expect(region.note).toMatch(/\$500|500\u00a0\$/);
  expect(page).toContain(`<a class="btn" href="#preview">${free.cta}</a>`);
  expect(Object.keys(planOptions[lang])).toEqual(["free", "standard", "pro", "region", "unsure"]);
  expect(planOptions[lang].free).toMatch(/^Winery Free \(/);
  expect(planOptions[lang].region).toMatch(/^Region \/ Trade Event \(/);
  expect(fields(lang).find(field => field.name === "plan")!.options).toEqual(Object.values(planOptions[lang]));
});

it("encodes the same subject and nine labeled lines for mail and clipboard", () => {
  const data = new FormData();
  data.set("company", "Château A & B + #1");
  data.set("email", "trade+eu@example.org");
  data.set("notes", "Pins?\nA & B");
  const {href, text} = businessInquiry(data);
  const url = new URL(href);
  expect(url.protocol + url.pathname).toBe("mailto:support@winegis.com");
  const subject = url.searchParams.get("subject");
  expect(subject).toBe("[WineGIS Business Preview] Château A & B + #1");
  const body = url.searchParams.get("body")!;
  expect(body.split("\r\n")).toHaveLength(9);
  expect(body).toContain("Work email: trade+eu@example.org");
  expect(body).toContain("Anything specific you want to show?: Pins? A & B");
  expect(text).toBe(subject + "\r\n\r\n" + body);
});

it("links back to the map before the page anchors", () => {
  const nav = html.match(/<nav aria-label="Business">(.*?)<\/nav>/s)![1];
  expect([...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, href, label]) => [label, href])).toEqual([
    ["Map", "/?lang=en"], ["Live preview", "#live-map"], ["Pricing", "#plans"], ["Request a preview", "#preview"],
  ]);
  const koNav = ko.match(/<nav aria-label="비즈니스">(.*?)<\/nav>/s)![1];
  expect([...koNav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, href, label]) => [label, href])).toEqual([
    ["지도", "/?lang=ko"], ["라이브 미리보기", "#live-map"], ["요금제", "#plans"], ["프리뷰 신청", "#preview"],
  ]);
});

it("keeps the business footer independent of regional navigation", () => {
  const footer = html.match(/<footer>(.*?)<\/footer>/s)![1];
  expect(footer.match(/href="([^"]+)"/g)).toEqual([
    'href="/?lang=en"', 'href="/?lang=en"', 'href="/about"', 'href="/contact"',
    'href="/privacy"', 'href="/terms"', 'href="/refund"', 'href="mailto:support@winegis.com"',
  ]);
  expect(footer).toContain("© 2026 WineGIS");
});

it("shares a large B2B card and the hreflang set across languages", () => {
  for (const page of [html, ko]) {
    for (const { lang, path } of BUSINESS_PAGES) expect(page).toContain(`<link rel="alternate" hreflang="${lang}" href="https://winegis.com${path}" />`);
    expect(page).toContain('<link rel="alternate" hreflang="x-default" href="https://winegis.com/business" />');
    expect(page).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(page).toContain('<meta property="og:image" content="https://winegis.com/og-business.png" />');
    expect(page).toContain('<meta name="twitter:image" content="https://winegis.com/og-business.png" />');
    expect(page).not.toContain('name="robots"');
    expect(page).not.toMatch(/singlefile/i);
  }
  expect(html).toContain('<meta property="og:title" content="3D Vineyard Maps for Wineries · WineGIS" />');
  expect(html).toContain('<meta property="og:description" content="Interactive 3D terrain embeds for Shopify, Commerce7, and cellar door iPads. Free verified winery listing, or paid plans from $39/mo with $0 setup." />');
  expect(ko).toContain('<html lang="ko"');
  expect(ko).toContain('<link rel="canonical" href="https://winegis.com/ko/business"');
  expect(ko).toContain("<title>와이너리를 위한 3D 산지 지도 · WineGIS</title>");
  expect(ko).toContain('<meta property="og:locale" content="ko_KR" />');
  expect(ko).toContain('<meta name="description" content="와이너리 웹사이트 임베드와 셀러도어 아이패드용 3D 지도. 무료 와이너리 인증부터 시작하거나, 셋업비 0원에 유료 요금제를 월 $39부터 이용하세요." />');
  expect(SITEMAP_PATHS).toContain("/ko/business");
  expect(sitemapXML()).toContain('<loc>https://winegis.com/ko/business</loc><xhtml:link rel="alternate" hreflang="fr" href="https://winegis.com/fr/business" />');
});

it("prerenders SoftwareApplication offers and the visible FAQ as JSON-LD", () => {
  const data = jsonLd(html);
  expect(data).toEqual(businessStructuredData("en"));
  const [app, faq] = data["@graph"];
  expect(app).toMatchObject({ "@type": "SoftwareApplication", name: "WineGIS for Wineries", applicationCategory: "BusinessApplication", inLanguage: "en" });
  expect(app.offers.map((offer: {name: string; price: number}) => [offer.name, offer.price])).toEqual([["Winery Free", 0], ["Winery Standard", 39], ["Winery Pro", 79]]);
  expect(app.offers[0].priceCurrency).toBe("USD");
  for (const offer of app.offers.slice(1)) {
    expect(offer.priceCurrency).toBe("USD");
    expect(offer.priceSpecification.map((spec: {price: number}) => spec.price)).toEqual([offer.price, offer.price * 10, 0]);
  }
  expect(faq["@type"]).toBe("FAQPage");
  expect(faq.mainEntity.map((q: {name: string; acceptedAnswer: {text: string}}) => [q.name, q.acceptedAnswer.text])).toEqual(copy.faq);
  const text = html.replace(/<[^>]+>/g, "");
  for (const [question, answer] of copy.faq) expect(text).toContain(question), expect(text).toContain(answer);
  const koData = jsonLd(ko);
  expect(koData).toEqual(businessStructuredData("ko"));
  const [koApp, koFaq] = koData["@graph"];
  expect(koApp).toMatchObject({ inLanguage: "ko", url: "https://winegis.com/ko/business" });
  expect(koFaq).toMatchObject({ "@type": "FAQPage", inLanguage: "ko" });
  expect(koFaq.mainEntity).toHaveLength(5);
  expect(koFaq.mainEntity.map((q: {name: string; acceptedAnswer: {text: string}}) => [q.name, q.acceptedAnswer.text])).toEqual(copies.ko.faq);
  const koText = ko.replace(/<[^>]+>/g, "");
  for (const [question, answer] of copies.ko.faq) expect(koText).toContain(question), expect(koText).toContain(answer);
});

it("renders the Korean page with the same sections, demos and email routing", () => {
  const text = ko.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&");
  const k = copies.ko;
  for (const value of [k.headline, k.subhead, k.proofLine, k.primary, k.secondary, k.formHeading, k.formLead, k.submit, k.placesHeading, k.terrainHeading, k.stepsHeading])
    expect(text).toContain(value);
  for (const [title, caption] of [...k.proof, ...k.places, ...k.terrain, ...k.steps]) {
    expect(text).toContain(title);
    expect(text).toContain(caption);
  }
  for (const [, ...plans] of k.rows) for (const value of plans) expect(text).toContain(value);
  expect(ko).toContain('src="/w/demo?embed=1&amp;lang=ko"');
  expect(ko).toContain('action="mailto:support@winegis.com"');
  expect(ko.match(/<(input|select|textarea)\b/g)).toHaveLength(9);
  expect(ko).toContain('href="#live-map">라이브 미리보기</a>');
  const {href} = businessInquiry(new FormData(), "ko");
  expect(new URL(href).searchParams.get("body")).toContain("업무용 이메일: ");
});

it("keeps new business copy free of dashes, semicolons and exclamation marks", () => {
  const strings = JSON.stringify([copies.ko, copies.fr, copies.it, copies.es, copies.ja]) + JSON.stringify([copy.title, copy.description, copy.ogTitle, copy.ogDescription, copy.faq, copy.billing]);
  expect(strings).not.toMatch(/[\u2013\u2014;!]/);
});

const languages = Object.keys(LANGUAGES) as Locale[];
/** Kind of every value, so a missing field or list entry shows up. */
const shape = (value: unknown): unknown => Array.isArray(value) ? value.map(shape)
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, shape(child)])) : typeof value;

it.each(languages)("serves a complete page of its own in %s", lang => {
  const path = lang === "en" ? "/business" : `/${lang}/business`, page = pageHTML(shell, path), c = copies[lang];
  expect(SITEMAP_PATHS).toContain(path);
  expect(page).toContain(`<html lang="${lang}"`);
  expect(page).toContain(`<link rel="canonical" href="https://winegis.com${path}"`);
  expect(page).toContain(`<title>${c.title}</title>`);
  expect(page).toContain(c.headline);
  expect(jsonLd(page)["@graph"][0]).toMatchObject({ inLanguage: lang, url: `https://winegis.com${path}` });
  const nav = page.match(/<nav class="business-languages"[^>]*>(.*?)<\/nav>/s)![1];
  expect([...nav.matchAll(/<a href="([^"]+)" hrefLang="(\w+)" lang="(\w+)"[^>]*>([^<]+)</g)].map(m => m.slice(1))).toEqual([
    ["/fr/business", "fr", "fr", "Français"], ["/it/business", "it", "it", "Italiano"], ["/es/business", "es", "es", "Español"],
    ["/business", "en", "en", "English"], ["/ja/business", "ja", "ja", "日本語"], ["/ko/business", "ko", "ko", "한국어"],
  ]);
  expect(nav.match(/aria-current="page">([^<]+)</)![1]).toBe(LANGUAGES[lang]);
  const prefix = lang === "en" ? "" : `/${lang}`;
  expect([c.home, ...c.footerNav.map(([href]) => href)]).toEqual([`/?lang=${lang}`, `/?lang=${lang}`,
    ...["about", "contact", "privacy", "terms", "refund"].map(id => `${prefix}/${id}`)]);
  expect(JSON.stringify([c, fields(lang)])).not.toMatch(/singlefile/i);
  if (lang !== "ko") expect(JSON.stringify([c, fields(lang)])).not.toMatch(/[가-힣]/);
});

it.each(["fr", "it", "es", "ja"] as const)("translates every field of the page and its form in %s", lang => {
  expect(shape(copies[lang])).toEqual(shape(copy));
  // Plan and brand names, example addresses and the brand line stay the same everywhere.
  const same = (a: unknown, b: unknown, path: string): string[] => typeof a === "string"
    ? a === b && /[a-z]{3}/.test(a) ? [path] : []
    : Object.keys(a as object).flatMap(key => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`));
  expect(same(copies[lang], copy, "")).toEqual([".eyebrow", ".plans.1", ".plans.2", ".plans.3", ...(lang === "fr" ? [".footerNav.2.1"] : [])]); // "Contact" is also French
  const labels = fields("en").map(field => field.label);
  fields(lang).forEach((field, index) => {
    expect(field.label).not.toBe(labels[index]);
    expect(field.options).toHaveLength(fields("en")[index].options.length);
  });
});

it.each([
  ["fr", "gratuite", "Domaine ou organisation"], ["it", "gratuita", "Cantina o ente"], ["es", "gratuita", "Bodega u organización"],
  ["en", "free", "Winery or organization"], ["ja", "無料", "ワイナリーまたは団体名"], ["ko", "무료", "와이너리 또는 기관명"],
] as const)("mentions the free listing beside the paid starting price and welcomes organizations in %s", (lang, free, company) => {
  const { subhead, description, ogDescription, ogAlt } = copies[lang];
  for (const text of [subhead, description, ogDescription, ogAlt]) {
    expect(text).toContain("39");
    expect(text.toLowerCase()).toContain(free);
  }
  expect(fields(lang).find(field => field.name === "company")?.label).toBe(company);
});

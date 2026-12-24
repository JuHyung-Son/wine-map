import type { Plugin } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { RegionGuide, guideCatalogs } from "./src/pages/RegionGuide";
import { findGuide, findInfoPage, GUIDE_PATHS, SITEMAP_GUIDE_PATHS, GUIDE_LANGUAGES, INFO_PAGES, INFO_PATHS, LISTED_REGION_GUIDES, guidePath, infoPath, type GuideLanguage, type RegionGuide as GuideRecord } from "./src/pages/regionGuides";
import { REGIONS, type RegionId } from "./src/regions";
import { BUSINESS_COPY, Business } from "./src/pages/Business";
import { FREE_PLAN, type BusinessLang } from "./src/pages/businessInquiry";
import { HomeLinks, StaticInfoPage } from "./src/pages/StaticInfoPage";
import { loadLocale, getLocale, setLocale, translate } from "./src/locale";
import { BRAND, BUSINESS_PAGES, businessHref, businessLang, fullTitle } from "./src/brand";
import { META } from "./src/pages/meta";
import { PAGES } from "./src/pages/routes";

const origin = "https://winegis.com";
/** Browsers that ignore SVG icons (Safari) use this 48px PNG. It is inline so no browser downloads the 459 kB brand PNG just for the tab icon. */
const FALLBACK_ICON = "data:image/png;base64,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";
/** Every generated HTML file. /guide and /about are in both PAGES and INFO_PATHS; emit once. */
const paths = [...new Set(["/", ...BUSINESS_PAGES.map(page => page.path), ...Object.keys(PAGES), ...INFO_PATHS, ...GUIDE_PATHS])];
/** Indexable URLs. English info pages live at the unprefixed path (x-default); other languages stay at /{lang}/…. Guides on hold (#12) are generated but not listed. */
export const SITEMAP_PATHS = ["/", ...BUSINESS_PAGES.map(page => page.path), ...Object.keys(PAGES).filter(p => !(INFO_PAGES as readonly string[]).includes(PAGES[p])), ...INFO_PATHS, ...SITEMAP_GUIDE_PATHS];
const LOCALES = {fr:'fr_FR',it:'it_IT',es:'es_ES',en:'en_US',ja:'ja_JP',ko:'ko_KR'} as const;
/** hreflang → path for `path` and its translations, or none when the page has no counterpart (or is on hold). English is x-default.
 * The homepage has one crawlable URL: its language is chosen on the client with ?lang=, and its canonical stays "/". */
export function alternatePaths(path: string): [string, string][] {
  const guide = findGuide(path);
  if (guide) return guide.guide.hold ? [] : [...GUIDE_LANGUAGES.map((l): [string, string] => [l, guidePath(l, guide.guide.slug)]), ["x-default", guidePath("en", guide.guide.slug)]];
  const info = findInfoPage(path);
  if (info) return [...GUIDE_LANGUAGES.map((l): [string, string] => [l, infoPath(l, info.id)]), ["x-default", infoPath("en", info.id)]];
  if (businessLang(path)) return [...BUSINESS_PAGES.map((page): [string, string] => [page.lang, page.path]), ["x-default", businessHref("en")]];
  return path === "/" ? [["en", "/"], ["x-default", "/"]] : [];
}
const alternateLinks = (path: string) => alternatePaths(path).map(([hreflang, href]) => `<link rel="alternate" hreflang="${hreflang}" href="${origin}${href}" />`).join("\n      ");
/** Render with the module locale set to `lang` (translate() reads it), then restore it. */
function inLocale<T>(lang: GuideLanguage, render: () => T): T {
  const previous = getLocale();
  setLocale(lang, false);
  try { return render(); } finally { setLocale(previous, false); }
}
type Card = {title: string; description: string; image: string; width: number; height: number; alt: string; twitter: "summary" | "summary_large_image"};
function staticPage(html: string, {lang, path, title, description, links, body, hydrate, noindex, jsonLd = "", card}: {lang: GuideLanguage; path: string; title: string; description: string; links: string; body: string; hydrate?: boolean; noindex?: boolean; jsonLd?: string; card?: Card}) {
  const url = origin + path;
  const styles = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join("\n") ?? '<link rel="stylesheet" href="/src/styles.css" />';
  // Interactive pages keep the app bundle so the form can mount; crawlers still see the static markup in #root.
  const scripts = hydrate ? (html.match(/<script type="module"[^>]*><\/script>|<script\b[^>]*src="\/assets\/[^"]+"[^>]*><\/script>/g)?.join("\n      ") ?? "") : "";
  const content = hydrate ? `<div id="root">${body}</div>\n      ${scripts}` : body;
  return `<!doctype html><html lang="${lang}" class="page-mode"><head>
      <meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${title}</title><meta name="description" content="${description}" />${noindex ? '\n      <meta name="robots" content="noindex,follow" />' : ""}
      <link rel="canonical" href="${url}" />
      ${links}
      ${card ? `<meta property="og:title" content="${card.title}" /><meta property="og:description" content="${card.description}" />
      <meta property="og:type" content="website" /><meta property="og:url" content="${url}" />
      <meta property="og:locale" content="${LOCALES[lang]}" /><meta property="og:site_name" content="WineGIS" />
      <meta property="og:image" content="${card.image}" /><meta property="og:image:width" content="${card.width}" /><meta property="og:image:height" content="${card.height}" /><meta property="og:image:alt" content="${card.alt}" />
      <meta name="twitter:card" content="${card.twitter}" /><meta name="twitter:title" content="${card.title}" /><meta name="twitter:description" content="${card.description}" />
      <meta name="twitter:image" content="${card.image}" /><meta name="twitter:image:alt" content="${card.alt}" />` : `<meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" />
      <meta property="og:type" content="website" /><meta property="og:url" content="${url}" />
      <meta property="og:locale" content="${LOCALES[lang]}" /><meta property="og:site_name" content="WineGIS" />
      <meta property="og:image" content="${origin}/brand/winegis-mark.png" /><meta name="twitter:card" content="summary" />`}
      ${jsonLd}
      <link rel="icon" type="image/svg+xml" sizes="any" href="/brand/winegis-mark.svg" /><link rel="icon" type="image/png" sizes="48x48" href="${FALLBACK_ICON}" />
      <script src="/google-tag.js" data-ga-id="G-NME0XLZP09"></script>
      ${styles}
    </head><body>${content}</body></html>`;
}
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const IMAGE_ALT = "WineGIS — 와인잔과 등고선을 결합한 로고";
/** Set or replace the root lang on an existing HTML shell. */
function withHtmlLang(html: string, lang: GuideLanguage): string {
  return html.replace(/<html\b([^>]*)>/i, (_match, attrs: string) => {
    const rest = String(attrs).replace(/\s*lang=(["']).*?\1/i, "").replace(/\s*lang=[^\s>]*/i, "");
    return `<html lang="${lang}"${rest}>`;
  });
}

/** Representative point of a mapped region: the center of its camera box. Entity pages omit this rather than reuse the parent center. */
function regionCenter(regionId: string): { latitude: number; longitude: number } | undefined {
  if (!Object.prototype.hasOwnProperty.call(REGIONS, regionId)) return undefined;
  const [west, south, east, north] = REGIONS[regionId as RegionId].box;
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return { latitude: round((south + north) / 2), longitude: round((west + east) / 2) };
}
const guideHeading = (copy: { title: string; h1?: string }) => copy.h1 ?? copy.title;
/** BreadcrumbList plus the place the guide describes. Region guides are a TouristDestination at the box centre; a village, climat or producer is a Place inside its region. */
export function guideStructuredData(lang: GuideLanguage, guide: GuideRecord, copy: { title: string; h1?: string; description: string; faq?: { q: string; a: string }[] }) {
  const url = origin + guidePath(lang, guide.slug);
  const parent = guide.item ? LISTED_REGION_GUIDES.find((item) => item.region === guide.region) : undefined;
  const crumbs: { "@type": "ListItem"; position: number; name: string; item: string }[] = [
    { "@type": "ListItem", position: 1, name: BRAND.name, item: origin + "/" },
  ];
  if (parent) {
    const parentCopy = guideCatalogs[lang].regions[parent.slug];
    crumbs.push({ "@type": "ListItem", position: crumbs.length + 1, name: guideHeading(parentCopy), item: origin + guidePath(lang, parent.slug) });
  }
  crumbs.push({ "@type": "ListItem", position: crumbs.length + 1, name: guideHeading(copy), item: url });
  const place: Record<string, unknown> = {
    "@type": guide.item ? "Place" : "TouristDestination",
    "@id": `${url}#place`,
    name: guideHeading(copy),
    description: copy.description,
    url,
  };
  if (!guide.item) {
    const geo = regionCenter(guide.region);
    if (geo) place.geo = { "@type": "GeoCoordinates", latitude: geo.latitude, longitude: geo.longitude };
  } else if (parent) {
    const parentUrl = origin + guidePath(lang, parent.slug);
    const parentCopy = guideCatalogs[lang].regions[parent.slug];
    place.containedInPlace = { "@type": "TouristDestination", "@id": `${parentUrl}#place`, name: guideHeading(parentCopy), url: parentUrl };
  }
  const webpage: Record<string, unknown> = {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: `${copy.title} · ${BRAND.name}`,
    description: copy.description,
    inLanguage: lang,
    isPartOf: { "@type": "WebSite", name: BRAND.name, url: origin + "/" },
    breadcrumb: { "@id": `${url}#breadcrumb` },
    about: { "@id": `${url}#place` },
    primaryImageOfPage: { "@type": "ImageObject", url: `${origin}/brand/winegis-mark.png` },
  };
  if (guide.reviewed && /^\d{4}-\d{2}-\d{2}$/.test(guide.reviewed)) webpage.dateModified = guide.reviewed;
  const graph: Record<string, unknown>[] = [webpage, { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: crumbs }, place];
  if (copy.faq?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: copy.faq.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
/** Monthly and annual price in USD; every paid plan has a $0 setup fee. */
const BUSINESS_PLANS = [["Winery Standard", 39], ["Winery Pro", 79]] as const;
const OG_BUSINESS = `${origin}/og-business.png`;
/** SoftwareApplication with the free listing and two subscription offers, plus the visible FAQ when the page has one. */
export function businessStructuredData(lang: BusinessLang) {
  const copy = BUSINESS_COPY[lang], url = origin + businessHref(lang);
  const price = (value: number, unitCode: "MON" | "ANN") => ({ "@type": "UnitPriceSpecification", price: value, priceCurrency: "USD", unitCode, referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode } });
  const graph: Record<string, unknown>[] = [{
    "@type": "SoftwareApplication",
    "@id": `${url}#app`,
    name: "WineGIS for Wineries",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url,
    image: OG_BUSINESS,
    description: copy.ogDescription,
    inLanguage: lang,
    offers: [{ "@type": "Offer", name: FREE_PLAN, url: `${url}#plans`, price: 0, priceCurrency: "USD" }, ...BUSINESS_PLANS.map(([name, monthly]) => ({
      "@type": "Offer",
      name,
      url: `${url}#plans`,
      price: monthly,
      priceCurrency: "USD",
      priceSpecification: [
        price(monthly, "MON"),
        price(monthly * 10, "ANN"),
        { "@type": "PriceSpecification", name: "Setup fee", price: 0, priceCurrency: "USD" },
      ],
    }))],
  }];
  if (copy.faq.length) graph.push({
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    inLanguage: lang,
    mainEntity: copy.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  });
  return { "@context": "https://schema.org", "@graph": graph };
}
function jsonLdScript(data: unknown): string {
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

export function pageHTML(html: string, path: string): string {
  const business = businessLang(path);
  if (business) {
    const copy = BUSINESS_COPY[business];
    return inLocale(business, () => staticPage(html, {
      lang: business, path, links: alternateLinks(path), hydrate: true,
      title: escape(copy.title), description: escape(copy.description),
      card: { title: escape(copy.ogTitle), description: escape(copy.ogDescription), image: OG_BUSINESS, width: 1200, height: 630,
        alt: escape(copy.ogAlt), twitter: "summary_large_image" },
      jsonLd: jsonLdScript(businessStructuredData(business)),
      body: renderToString(createElement(Business, {lang: business})),
    }));
  }
  const found = findGuide(path);
  if (found) {
    const {lang,guide} = found, copy=guideCatalogs[lang].regions[guide.slug];
    return inLocale(lang, () => staticPage(html, {lang, path, title: escape(copy.title+" · WineGIS"), description: escape(copy.description),
      links: alternateLinks(path), noindex: !!guide.hold, jsonLd: jsonLdScript(guideStructuredData(lang, guide, copy)),
      body: renderToStaticMarkup(createElement(RegionGuide,{lang,guide}))}));
  }
  const info = findInfoPage(path);
  if (info) {
    const {lang,id} = info, [name, desc] = META[id];
    return inLocale(lang, () => staticPage(html, {lang, path, title: escape(`${translate(name)} · WineGIS`), description: escape(translate(desc)),
      links: alternateLinks(path), body: renderToStaticMarkup(createElement(StaticInfoPage,{lang,id})), hydrate: id === "contact"}));
  }
  // Remaining shell: the homepage is English-first. Info pages are handled above.
  const id = PAGES[path];
  const lang: GuideLanguage = "en";
  return inLocale(lang, () => {
    const meta = id ? META[id] : undefined;
    const title = escape(fullTitle(meta?.[0]));
    const description = escape(translate(meta?.[1] ?? BRAND.description));
    const url = origin + path;
    const alt = escape(translate(IMAGE_ALT));
    const jsonLd = path === "/" ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: BRAND.name, alternateName: translate(BRAND.tagline), url: origin + "/", inLanguage: "en", description: translate(BRAND.description) })}</script>` : "";
    return withHtmlLang(html, lang).replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, `<!--seo:start-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    ${alternateLinks(path)}
    <link rel="icon" type="image/svg+xml" sizes="any" href="/brand/winegis-mark.svg" /><link rel="icon" type="image/png" sizes="48x48" href="${FALLBACK_ICON}" />
    <link rel="apple-touch-icon" href="/brand/winegis-mark.png" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="${BRAND.name}" />
    <meta property="og:locale" content="${LOCALES[lang]}" />
    <meta property="og:image" content="${origin}/brand/winegis-mark.png" />
    <meta property="og:image:width" content="1254" />
    <meta property="og:image:height" content="1254" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${origin}/brand/winegis-mark.png" />
    <meta name="twitter:image:alt" content="${alt}" />
    ${jsonLd}
    <!--seo:end-->`)
      // Other pages are generated from the built homepage, so always reset #root (HomeLinks contains no <div>).
      .replace(/<div id="root">[\s\S]*?<\/div>/, path === "/" ? `<div id="root">${renderToStaticMarkup(createElement(HomeLinks))}</div>` : '<div id="root"></div>');
  });
}

/** <lastmod> is the guide's own review date (W3C date) when it has one; other pages omit it rather than guess. */
export function lastmodOf(path: string): string | undefined {
  const reviewed = findGuide(path)?.guide.reviewed;
  return reviewed && /^\d{4}-\d{2}-\d{2}$/.test(reviewed) ? reviewed : undefined;
}

/** sitemap.xml: one <url> per SITEMAP_PATHS entry, with its hreflang alternates so the sitemap agrees with the page markup. */
export function sitemapXML(): string {
  const entry = (path: string) => {
    const lastmod = lastmodOf(path);
    const alternates = alternatePaths(path).map(([hreflang, href]) => `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${origin}${href}" />`);
    return `  <url><loc>${origin}${path}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}${alternates.join("")}</url>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${SITEMAP_PATHS.map(entry).join("\n")}\n</urlset>\n`;
}

/** Reuse Vite's built shell; only the head differs, not the React application. */
export function seoPages(): Plugin {
  return {
    name: "seo-pages",
    enforce: "post",
    async transformIndexHtml(html, context) {
      await Promise.all(GUIDE_LANGUAGES.map(loadLocale));
      const path = context.path.replace(/\/$/, "") || "/";
      if (path === "/demo/singlefile.html" || path === "/p/demo.html") return html;
      return pageHTML(html, path === "/index.html" ? "/" : path);
    },
    generateBundle(_, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") throw new Error("Missing built index.html");
      for (const path of paths.slice(1)) {
        this.emitFile({ type: "asset", fileName: `${path.slice(1)}.html`, source: pageHTML(String(index.source), path) });
      }
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemapXML() });
    },
  };
}

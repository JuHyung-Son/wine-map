import type { Plugin } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RegionGuide, guideCatalogs } from "./src/pages/RegionGuide";
import { findGuide, findInfoPage, GUIDE_PATHS, SITEMAP_GUIDE_PATHS, GUIDE_LANGUAGES, INFO_PAGES, INFO_PATHS, guidePath, infoPath, type GuideLanguage } from "./src/pages/regionGuides";
import { HomeLinks, StaticInfoPage } from "./src/pages/StaticInfoPage";
import { getLocale, setLocale, translate } from "./src/locale";
import { BRAND, fullTitle } from "./src/brand";
import { META } from "./src/pages/meta";
import { PAGES } from "./src/pages/routes";

const origin = "https://winegis.com";
/** Every generated HTML file. /guide and /about are in both PAGES and INFO_PATHS; emit once. */
const paths = [...new Set(["/", ...Object.keys(PAGES), ...INFO_PATHS, ...GUIDE_PATHS])];
/** Indexable URLs. English info pages live at the unprefixed path (x-default); Korean and Japanese stay at /{ko,ja}/…. Guides on hold (#12) are generated but not listed. */
export const SITEMAP_PATHS = ["/", ...Object.keys(PAGES).filter(p => !(INFO_PAGES as readonly string[]).includes(PAGES[p])), ...INFO_PATHS, ...SITEMAP_GUIDE_PATHS];
const LOCALES = {ko:'ko_KR',en:'en_US',ja:'ja_JP'} as const;
/** hreflang → path for `path` and its translations, or none when the page has no counterpart (or is on hold). English is x-default.
 * The homepage has one crawlable URL: its language is chosen on the client with ?lang=, and its canonical stays "/". */
export function alternatePaths(path: string): [string, string][] {
  const guide = findGuide(path);
  if (guide) return guide.guide.hold ? [] : [...GUIDE_LANGUAGES.map((l): [string, string] => [l, guidePath(l, guide.guide.slug)]), ["x-default", guidePath("en", guide.guide.slug)]];
  const info = findInfoPage(path);
  if (info) return [...GUIDE_LANGUAGES.map((l): [string, string] => [l, infoPath(l, info.id)]), ["x-default", infoPath("en", info.id)]];
  return path === "/" ? [["en", "/"], ["x-default", "/"]] : [];
}
const alternateLinks = (path: string) => alternatePaths(path).map(([hreflang, href]) => `<link rel="alternate" hreflang="${hreflang}" href="${origin}${href}" />`).join("\n      ");
/** Render with the module locale set to `lang` (translate() reads it), then restore it. */
function inLocale<T>(lang: GuideLanguage, render: () => T): T {
  const previous = getLocale();
  setLocale(lang, false);
  try { return render(); } finally { setLocale(previous, false); }
}
function staticPage(html: string, {lang, path, title, description, links, body, hydrate, noindex}: {lang: GuideLanguage; path: string; title: string; description: string; links: string; body: string; hydrate?: boolean; noindex?: boolean}) {
  const url = origin + path;
  const styles = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join("\n") ?? '<link rel="stylesheet" href="/src/styles.css" />';
  // Contact keeps the app bundle so the form can mount; crawlers still see the static markup in #root.
  const scripts = hydrate ? (html.match(/<script type="module"[^>]*><\/script>|<script\b[^>]*src="\/assets\/[^"]+"[^>]*><\/script>/g)?.join("\n      ") ?? "") : "";
  const content = hydrate ? `<div id="root">${body}</div>\n      ${scripts}` : body;
  return `<!doctype html><html lang="${lang}" class="page-mode"><head>
      <meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${title}</title><meta name="description" content="${description}" />${noindex ? '\n      <meta name="robots" content="noindex,follow" />' : ""}
      <link rel="canonical" href="${url}" />
      ${links}
      <meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" />
      <meta property="og:type" content="website" /><meta property="og:url" content="${url}" />
      <meta property="og:locale" content="${LOCALES[lang]}" /><meta property="og:site_name" content="WineGIS" />
      <meta property="og:image" content="${origin}/brand/winegis-mark.png" /><meta name="twitter:card" content="summary" />
      <link rel="icon" type="image/png" href="/brand/winegis-mark.png" />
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

export function pageHTML(html: string, path: string): string {
  const found = findGuide(path);
  if (found) {
    const {lang,guide} = found, copy=guideCatalogs[lang].regions[guide.slug];
    return staticPage(html, {lang, path, title: escape(copy.title+" · WineGIS"), description: escape(copy.description),
      links: alternateLinks(path), noindex: !!guide.hold, body: renderToStaticMarkup(createElement(RegionGuide,{lang,guide}))});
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
    <link rel="icon" type="image/png" href="/brand/winegis-mark.png" />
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
    transformIndexHtml(html, context) {
      const path = context.path.replace(/\/$/, "") || "/";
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

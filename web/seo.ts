import type { Plugin } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RegionGuide, guideCatalogs } from "./src/pages/RegionGuide";
import { findGuide, findInfoPage, GUIDE_PATHS, GUIDE_LANGUAGES, INFO_PATHS, guidePath, infoPath, type GuideLanguage } from "./src/pages/regionGuides";
import { HomeLinks, StaticInfoPage } from "./src/pages/StaticInfoPage";
import { getLocale, setLocale, translate } from "./src/locale";
import { BRAND, fullTitle } from "./src/brand";
import { META } from "./src/pages/meta";
import { PAGES } from "./src/pages/routes";

const origin = "https://winegis.com";
/** Every generated HTML file. */
const paths = ["/", ...Object.keys(PAGES), ...INFO_PATHS, ...GUIDE_PATHS];
/** Indexable URLs: one URL per language for guides and info pages; /guide and /about canonicalise to /en/…. */
export const SITEMAP_PATHS = ["/", ...Object.keys(PAGES).filter(p => p !== "/guide" && p !== "/about"), ...INFO_PATHS, ...GUIDE_PATHS];
const LOCALES = {ko:'ko_KR',en:'en_US',ja:'ja_JP'} as const;
const alternates = (href: (lang: GuideLanguage) => string) =>
  [...GUIDE_LANGUAGES.map(l=>`<link rel="alternate" hreflang="${l}" href="${origin}${href(l)}" />`), `<link rel="alternate" hreflang="x-default" href="${origin}${href("en")}" />`].join("\n      ");
/** Render with the module locale set to `lang` (translate() reads it), then restore it. */
function inLocale<T>(lang: GuideLanguage, render: () => T): T {
  const previous = getLocale();
  setLocale(lang, false);
  try { return render(); } finally { setLocale(previous, false); }
}
function staticPage(html: string, {lang, path, title, description, links, body}: {lang: GuideLanguage; path: string; title: string; description: string; links: string; body: string}) {
  const url = origin + path;
  const styles = html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join("\n") ?? '<link rel="stylesheet" href="/src/styles.css" />';
  return `<!doctype html><html lang="${lang}" class="page-mode"><head>
      <meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${title}</title><meta name="description" content="${description}" />
      <link rel="canonical" href="${url}" />
      ${links}
      <meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" />
      <meta property="og:type" content="website" /><meta property="og:url" content="${url}" />
      <meta property="og:locale" content="${LOCALES[lang]}" /><meta property="og:site_name" content="WineGIS" />
      <meta property="og:image" content="${origin}/brand/winegis-mark.png" /><meta name="twitter:card" content="summary" />
      <link rel="icon" type="image/png" href="/brand/winegis-mark.png" />
      <script src="/google-tag.js" data-ga-id="G-NME0XLZP09"></script>
      ${styles}
    </head><body>${body}</body></html>`;
}
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function pageHTML(html: string, path: string): string {
  const found = findGuide(path);
  if (found) {
    const {lang,guide} = found, copy=guideCatalogs[lang].regions[guide.slug];
    return staticPage(html, {lang, path, title: escape(copy.title+" · WineGIS"), description: escape(copy.description),
      links: alternates(l => guidePath(l, guide.slug)), body: renderToStaticMarkup(createElement(RegionGuide,{lang,guide}))});
  }
  const info = findInfoPage(path);
  if (info) {
    const {lang,id} = info, [name, desc] = META[id];
    return inLocale(lang, () => staticPage(html, {lang, path, title: escape(`${translate(name)} · WineGIS`), description: escape(translate(desc)),
      links: alternates(l => infoPath(l, id)), body: renderToStaticMarkup(createElement(StaticInfoPage,{lang,id}))}));
  }
  const id = PAGES[path], meta = META[id];
  const title = escape(fullTitle(meta?.[0]));
  const description = escape(meta?.[1] ?? BRAND.description);
  // /guide and /about follow the visitor's saved language in the app, so crawlers are
  // pointed at the static page per language instead (#2).
  const legacy = id === "guide" || id === "about" ? id : undefined;
  const url = origin + (legacy ? infoPath("en", legacy) : path);
  return html.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, `<!--seo:start-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />${legacy ? "\n    " + alternates(l => infoPath(l, legacy)) : ""}
    <link rel="icon" type="image/png" href="/brand/winegis-mark.png" />
    <link rel="apple-touch-icon" href="/brand/winegis-mark.png" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="${BRAND.name}" />
    <meta property="og:locale" content="ko_KR" />
    <meta property="og:image" content="${origin}/brand/winegis-mark.png" />
    <meta property="og:image:width" content="1254" />
    <meta property="og:image:height" content="1254" />
    <meta property="og:image:alt" content="WineGIS — 와인잔과 등고선을 결합한 로고" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${origin}/brand/winegis-mark.png" />
    <meta name="twitter:image:alt" content="WineGIS — 와인잔과 등고선을 결합한 로고" />
    ${path === "/" ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: BRAND.name, alternateName: "와인 산지 지도", url: origin + "/", inLanguage: "ko", description: BRAND.description })}</script>` : ""}
    <!--seo:end-->`)
    // Other pages are generated from the built homepage, so always reset #root (HomeLinks contains no <div>).
    .replace(/<div id="root">[\s\S]*?<\/div>/, path === "/" ? `<div id="root">${renderToStaticMarkup(createElement(HomeLinks))}</div>` : '<div id="root"></div>');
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
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${SITEMAP_PATHS.map(path => `  <url><loc>${origin}${path}</loc></url>`).join("\n")}\n</urlset>\n` });
    },
  };
}

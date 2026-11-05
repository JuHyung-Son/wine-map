import type { Plugin } from "vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RegionGuide, guideCatalogs } from "./src/pages/RegionGuide";
import { findGuide, GUIDE_PATHS, GUIDE_LANGUAGES, guidePath } from "./src/pages/regionGuides";
import { BRAND, fullTitle } from "./src/brand";
import { META } from "./src/pages/meta";
import { PAGES } from "./src/pages/routes";

const origin = "https://winegis.com";
const paths = ["/", ...Object.keys(PAGES), ...GUIDE_PATHS];
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function pageHTML(html: string, path: string): string {
  const found = findGuide(path);
  if (found) {
    const {lang,guide} = found, copy=guideCatalogs[lang].regions[guide.slug];
    const title=escape(copy.title+" · WineGIS"), description=escape(copy.description), url=origin+path;
    const styles=html.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)?.join("\n") ?? '<link rel="stylesheet" href="/src/styles.css" />';
    return `<!doctype html><html lang="${lang}" class="page-mode"><head>
      <meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${title}</title><meta name="description" content="${description}" />
      <link rel="canonical" href="${url}" />
      ${GUIDE_LANGUAGES.map(l=>`<link rel="alternate" hreflang="${l}" href="${origin}${guidePath(l,guide.slug)}" />`).join('\n')}
      <meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" />
      <meta property="og:type" content="website" /><meta property="og:url" content="${url}" />
      <meta property="og:locale" content="${{ko:'ko_KR',en:'en_US',ja:'ja_JP'}[lang]}" /><meta property="og:site_name" content="WineGIS" />
      <link rel="icon" type="image/png" href="/brand/winegis-mark.png" />
      <script src="/google-tag.js" data-ga-id="G-NME0XLZP09"></script>
      ${styles}
    </head><body>${renderToStaticMarkup(createElement(RegionGuide,{lang,guide}))}</body></html>`;
  }
  const meta = META[PAGES[path]];
  const title = escape(fullTitle(meta?.[0]));
  const description = escape(meta?.[1] ?? BRAND.description);
  const url = origin + path;
  return html.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, `<!--seo:start-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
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
    <!--seo:end-->`);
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
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(path => `  <url><loc>${origin}${path}</loc></url>`).join("\n")}\n</urlset>\n` });
    },
  };
}

import { describe, expect, it } from "vitest";
import { pageHTML } from "./seo";
import { PAGES } from "./src/pages/routes";
import { META } from "./src/pages/meta";

describe("initial HTML SEO", () => {
  const shell = '<html><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
  it("provides homepage metadata and website identity", () => {
    const html = pageHTML(shell, "/");
    expect(html).toContain('<link rel="canonical" href="https://winegis.com/"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('<title>WineGIS · 와인 산지 지도</title>');
    expect(html).toContain('rel="icon" type="image/png" href="/brand/winegis-mark.png"');
    expect(html).toContain('property="og:image" content="https://winegis.com/brand/winegis-mark.png"');
  });
  for (const [path, id] of Object.entries(PAGES)) {
    it(`replaces the homepage metadata for ${path}`, () => {
      const html = pageHTML(pageHTML(shell, "/"), path);
      expect(html).toContain(`<title>${META[id][0]} · WineGIS</title>`);
      expect(html).toContain(`content="${META[id][1]}"`);
      expect(html).toContain(`href="https://winegis.com${path}"`);
      expect(html).toContain(`property="og:url" content="https://winegis.com${path}"`);
      expect(html.match(/rel="canonical"/g)).toHaveLength(1);
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html).not.toContain('"@type":"WebSite"');
      expect(html).toContain('<div id="root"></div>');
    });
  }
});

import {GUIDE_PATHS, findGuide, guidePath, guideMapHref} from './src/pages/regionGuides';
import {guideCatalogs} from './src/pages/RegionGuide';
describe('multilingual static region guides',()=>{
 const shell='<html lang="ko"><head><link rel="stylesheet" href="/assets/site.css" /><!--seo:start--><!--seo:end--></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';
 for(const path of GUIDE_PATHS) it(path,()=>{
  const {lang,guide}=findGuide(path)!;
  const copy=guideCatalogs[lang].regions[guide.slug];
  const escaped=(text:string)=>text.replaceAll('&','&amp;').replaceAll("'",'&#x27;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const html=pageHTML(shell,path);
  expect(html).toContain(`<html lang="${lang}"`);
  expect(html).toContain(`<h1>${copy.title}</h1>`);
  expect(html).toContain(escaped(copy.intro));
  expect(html).toContain(escaped(copy.limitations));
  expect(html).toContain(`rel="canonical" href="https://winegis.com${path}"`);
  for(const l of ['ko','en','ja'] as const) expect(html).toContain(`hreflang="${l}" href="https://winegis.com${guidePath(l,guide.slug)}"`);
  expect(html).toContain(`href="${guideMapHref(lang,guide).replaceAll("&","&amp;")}"`);
  expect(html).toContain('href="/assets/site.css"');
  expect(html).toContain('<script src="/google-tag.js" data-ga-id="G-NME0XLZP09"></script>');
  expect(html).not.toContain('/assets/app.js');
  expect(html).not.toContain('/api/climats');
  for(const source of guide.sources) expect(html).toContain(escaped(source.url));
 });
 it('has matching complete language catalogs',()=>{
  function shape(x:unknown):unknown {return Array.isArray(x)?x.map(shape):typeof x==='object'&&x?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,shape(v)])):typeof x;}
  expect(shape(guideCatalogs.en)).toEqual(shape(guideCatalogs.ko));
  expect(shape(guideCatalogs.ja)).toEqual(shape(guideCatalogs.ko));
  expect(findGuide('/en/regions/missing')).toBeNull();
 });
});

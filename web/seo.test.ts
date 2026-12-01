import { describe, expect, it } from "vitest";
import { pageHTML } from "./seo";

describe("initial HTML SEO", () => {
  const shell = '<html><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
  it("provides homepage metadata and website identity", () => {
    const html = pageHTML(shell, "/");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<link rel="canonical" href="https://winegis.com/"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).toContain('"inLanguage":"en"');
    expect(html).toContain('<title>WineGIS · Wine region map</title>');
    expect(html).toContain('content="Explore Burgundy vineyards and classified Bordeaux estates through terrain, geology, history and wine classifications."');
    expect(html).toContain('property="og:locale" content="en_US"');
    expect(html).toContain('rel="icon" type="image/png" href="/brand/winegis-mark.png"');
    expect(html).toContain('property="og:image" content="https://winegis.com/brand/winegis-mark.png"');
  });
  // /privacy, /contact and /releases are static English info pages, covered with /ko and /ja below.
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

import {INFO_PATHS, REGION_GUIDES, findInfoPage, infoPath} from './src/pages/regionGuides';
import {SITEMAP_PATHS} from './seo';
import {getLocale} from './src/locale';
describe('crawlable guide and about pages (#1, #2, #12)',()=>{
 const shell='<html lang="ko"><head><link rel="stylesheet" href="/assets/site.css" /><!--seo:start--><!--seo:end--></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';
 const titles={
  guide:{ko:'사용 가이드',en:'User guide',ja:'ユーザーガイド'},
  about:{ko:'소개',en:'About',ja:'このアプリについて'},
  privacy:{ko:'개인정보처리방침',en:'Privacy policy',ja:'プライバシーポリシー'},
  contact:{ko:'문의',en:'Contact',ja:'連絡先'},
  releases:{ko:'업데이트 내역',en:'Release notes',ja:'リリースノート'},
 } as const;
 const minLength={guide:2000,about:2000,privacy:2000,contact:400,releases:400} as const;
 for(const path of INFO_PATHS) it(path,()=>{
  const {lang,id}=findInfoPage(path)!;
  const html=pageHTML(shell,path);
  expect(html).toContain(`<html lang="${lang}"`);
  expect(html).toContain(`<title>${titles[id][lang]} · WineGIS</title>`);
  expect(html.match(/rel="canonical"/g)).toHaveLength(1);
  expect(html).toContain(`<link rel="canonical" href="https://winegis.com${path}" />`);
  for(const l of ['ko','en','ja'] as const) expect(html).toContain(`hreflang="${l}" href="https://winegis.com${infoPath(l,id)}"`);
  expect(html).toContain(`hreflang="x-default" href="https://winegis.com${infoPath('en',id)}"`);
  expect(html).not.toMatch(/noindex/);
  if(id==='contact'){
    expect(html).toContain('<div id="root">');
    expect(html).toContain('/assets/app.js');
    expect(html).toContain('contact-form');
  }else{
    expect(html).not.toContain('/assets/app.js');
  }
  // Real content in the initial HTML, in the page's language (only the language switch names Korean).
  const text=html.replace(/<head>[\s\S]*<\/head>/,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  expect(text.length).toBeGreaterThan(minLength[id]);
  if(lang!=='ko') expect(text.replaceAll('한국어','')).not.toMatch(/[가-힣]/);
  if(id==='about') expect(html).toContain('id="sources"');
  for(const g of REGION_GUIDES) expect(html).toContain(`href="${guidePath(lang,g.slug)}"`);
  // Rendering in another language must not leak into later renders.
  expect(getLocale()).toBe('ko');
 });
 it('links the homepage shell to the guides for crawlers',()=>{
  const html=pageHTML(shell,'/');
  for(const g of REGION_GUIDES) expect(html).toContain(`<a href="${guidePath('en',g.slug)}">`);
  for(const path of ['/guide','/about','/ko/guide','/ja/guide']) expect(html).toContain(`href="${path}"`);
  expect(pageHTML(shell,'/releases')).toContain('<html lang="en"');
  expect(pageHTML(shell,'/releases')).toContain('<title>Release notes · WineGIS</title>');
  expect(pageHTML(shell,'/releases')).not.toContain('boot-links');
  expect(pageHTML(shell,'/privacy')).toContain('hreflang="x-default" href="https://winegis.com/privacy"');
  expect(pageHTML(shell,'/contact')).toContain('hreflang="x-default" href="https://winegis.com/contact"');
 });
 it('adds x-default to region guides',()=>{
  expect(pageHTML(shell,'/ja/regions/bordeaux')).toContain('hreflang="x-default" href="https://winegis.com/en/regions/bordeaux"');
 });
 it('lists one URL per language in the sitemap',()=>{
  expect(SITEMAP_PATHS).toContain('/guide');
  expect(SITEMAP_PATHS).toContain('/about');
  expect(SITEMAP_PATHS).toContain('/privacy');
  expect(SITEMAP_PATHS).toContain('/contact');
  expect(SITEMAP_PATHS).toContain('/releases');
  for(const id of ['guide','about','privacy','contact','releases']) expect(SITEMAP_PATHS).not.toContain(`/en/${id}`);
  for(const path of [...INFO_PATHS,...GUIDE_PATHS]) expect(SITEMAP_PATHS).toContain(path);
  for(const region of ['bordeaux','champagne','rhone','sonoma','willamette-valley']) expect(SITEMAP_PATHS).toContain(`/en/regions/${region}`);
  expect(new Set(SITEMAP_PATHS).size).toBe(SITEMAP_PATHS.length);
 });
 it('treats /guide as the English default',()=>{
  expect(infoPath('en','guide')).toBe('/guide');
  expect(infoPath('en','about')).toBe('/about');
  expect(infoPath('ko','guide')).toBe('/ko/guide');
  expect(findInfoPage('/guide')).toEqual({lang:'en',id:'guide'});
  expect(findInfoPage('/en/guide')).toBeNull();
  const html=pageHTML(shell,'/guide');
  expect(html).toContain('<html lang="en"');
  expect(html).toContain('<title>User guide · WineGIS</title>');
  expect(html).toContain('hreflang="en" href="https://winegis.com/guide"');
  expect(html).toContain('hreflang="x-default" href="https://winegis.com/guide"');
  expect(html).toContain('hreflang="ko" href="https://winegis.com/ko/guide"');
  expect(html).toContain('hreflang="ja" href="https://winegis.com/ja/guide"');
  expect(html).toContain('<link rel="canonical" href="https://winegis.com/guide" />');
  expect(html).not.toMatch(/noindex/);
 });
});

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
    expect(html).toContain('<title>WineGIS · Interactive 3D wine region map</title>');
    expect(html).toContain('content="WineGIS is a 3D wine map: appellation boundaries, terrain, producers and classifications for Burgundy, Bordeaux, Champagne, Rhône, Barolo, Napa and more."');
    expect(html).toContain('property="og:locale" content="en_US"');
    expect(html).toContain('rel="icon" type="image/svg+xml" sizes="any" href="/brand/winegis-mark.svg"');
    expect(html).toMatch(/rel="icon" type="image\/png" sizes="48x48" href="data:image\/png;base64,/);
    expect(html).not.toContain('rel="icon" type="image/png" href="/brand/winegis-mark.png"');
    expect(html).toContain('property="og:image" content="https://winegis.com/brand/winegis-mark.png"');
  });
  // /privacy, /terms, /refund, /contact and /releases are static English info pages, covered with /ko and /ja below.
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
  expect(html).toContain(`<h1>${escaped(copy.h1 ?? copy.title)}</h1>`);
  expect(html).toContain(escaped(copy.intro));
  const tip = 'Paste a Burgundy label into the search box to go straight to its climat and producer.';
  if (path === '/en/regions/burgundy') {
    expect(html).toContain(`<p>${tip}</p><a class="region-map-link"`);
  } else if (guide.slug === 'burgundy' && ['fr','it','es'].includes(lang)) {
    expect(html).toContain(`<p>${escaped(copy.searchTip!)}</p><a class="region-map-link"`);
  } else {
    expect(copy.searchTip).toBeUndefined();
    expect(html).not.toContain(tip);
  }
  expect(html).toContain(escaped(copy.limitations));
  expect(html).toContain(`rel="canonical" href="https://winegis.com${path}"`);
  if(guide.hold){
   expect(html).toContain('<meta name="robots" content="noindex,follow" />');
   expect(html).not.toContain('hreflang="');
  }else{
   expect(html).not.toMatch(/noindex/);
   for(const l of GUIDE_LANGUAGES) expect(html).toContain(`hreflang="${l}" href="https://winegis.com${guidePath(l,guide.slug)}"`);
  }
  expect(html).toContain(`href="${guideMapHref(lang,guide).replaceAll("&","&amp;")}"`);
  expect(html).toContain('href="/assets/site.css"');
  expect(html).toContain('<script src="/google-tag.js" data-ga-id="G-NME0XLZP09"></script>');
  expect(html).not.toContain('/assets/app.js');
  expect(html).not.toContain('/api/climats');
  for(const source of guide.sources) expect(html).toContain(escaped(source.url));
 });
 it('has matching complete language catalogs',()=>{
  function shape(x:unknown):unknown {return Array.isArray(x)?x.map(shape):typeof x==='object'&&x?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,shape(v)])):typeof x;}
  // The English guides behind the search-result pages may run longer than the Korean and Japanese ones (SEO), so the number of
  // sections and their optional links can differ per language, and English may include a separate h1 or search tip. Everything else must match key for key.
  const catalog=(c:typeof guideCatalogs.en)=>({common:shape(c.common),regions:Object.fromEntries(Object.entries(c.regions).map(([slug,{h1:_h1,searchTip:_tip,...r}])=>[slug,{...(shape({...r,sections:[]}) as object),sections:r.sections.every(s=>typeof s.title==='string'&&typeof s.text==='string')}]))});
  expect(catalog(guideCatalogs.en)).toEqual(catalog(guideCatalogs.ko));
  expect(catalog(guideCatalogs.ja)).toEqual(catalog(guideCatalogs.ko));
  for(const lang of GUIDE_LANGUAGES) for(const [slug,r] of Object.entries(guideCatalogs[lang].regions)) expect(r.sections.length,`${lang} ${slug}`).toBeGreaterThanOrEqual(1);
  expect(findGuide('/en/regions/missing')).toBeNull();
 });
});

import {INFO_PATHS, LISTED_REGION_GUIDES, findInfoPage, infoPath} from './src/pages/regionGuides';
import {SITEMAP_PATHS} from './seo';
import {getLocale} from './src/locale';
import {businessLang} from './src/brand';
describe('crawlable guide and about pages (#1, #2, #12)',()=>{
 const shell='<html lang="ko"><head><link rel="stylesheet" href="/assets/site.css" /><!--seo:start--><!--seo:end--></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';
 const titles={
  guide:{fr:'Guide d’utilisation',it:'Guida all’uso',es:'Guía de uso',ko:'사용 가이드',en:'User guide',ja:'ユーザーガイド'},
  about:{fr:'À propos',it:'Informazioni',es:'Acerca de',ko:'소개',en:'About',ja:'このアプリについて'},
  privacy:{fr:'Politique de confidentialité',it:'Informativa sulla privacy',es:'Política de privacidad',ko:'개인정보처리방침',en:'Privacy policy',ja:'プライバシーポリシー'},
  terms:{fr:'Conditions d’utilisation',it:'Termini di servizio',es:'Condiciones del servicio',ko:'이용약관',en:'Terms of Service',ja:'利用規約'},
  refund:{fr:'Politique de remboursement',it:'Politica di rimborso',es:'Política de reembolso',ko:'환불 정책',en:'Refund Policy',ja:'返金ポリシー'},
  contact:{fr:'Contact',it:'Contatti',es:'Contacto',ko:'문의',en:'Contact',ja:'連絡先'},
  releases:{fr:'Nouveautés',it:'Novità',es:'Novedades',ko:'업데이트 내역',en:'Release notes',ja:'リリースノート'},
 } as const;
 const minLength={guide:2000,about:2000,privacy:2000,terms:2000,refund:2000,contact:400,releases:400} as const;
 for(const path of INFO_PATHS) it(path,()=>{
  const {lang,id}=findInfoPage(path)!;
  const html=pageHTML(shell,path);
  if (id === 'about') {
    const subtitle = 'Understand the land. Discover the wine.';
    if (lang === 'en') {
      expect(html).toContain(`<h1>A geographic information system for wine</h1><p class="lead">${subtitle}</p><p>Find the place behind a wine label on a 3D map of its terrain, boundaries and soils. WineGIS is built on public geographic data, and terrain for key regions is prepared in advance.</p>`);
    } else {
      expect(html).not.toContain(subtitle);
      expect(html.match(/class="feature-card"/g)).toHaveLength(6);
      expect(html).not.toContain("Type the label, find the vineyard");
    }
  }
  expect(html).toContain(`<html lang="${lang}"`);
  expect(html).toContain(`<title>${titles[id][lang]} · WineGIS</title>`);
  expect(html.match(/rel="canonical"/g)).toHaveLength(1);
  expect(html).toContain(`<link rel="canonical" href="https://winegis.com${path}" />`);
  for(const l of GUIDE_LANGUAGES) expect(html).toContain(`hreflang="${l}" href="https://winegis.com${infoPath(l,id)}"`);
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
  if(id==='about'){
    if (lang === "en") {
      expect(html).not.toContain('class="feature-cards"');
      expect([...html.matchAll(/<section><h2>([^<]+)<\/h2>/g)].map(m => m[1])).toEqual([
        "Type the label, find the vineyard",
        "See the slope, the sunlight and the soil beneath it",
        "Boundaries from official and public data, ready to share",
      ]);
      expect(html).toContain("Roumier Bonnes-Mares Grand Cru");
      expect(html).toContain("Open the Weather panel and move its time slider to watch solar slope shading shift across seasons and hours with a live sun compass");
      expect(html).toContain("Slope and aspect analysis is available in Burgundy. Terrain detail varies by region.");
      expect(html).toContain("191 classified Bordeaux châteaux and 3,075 cadastral lieux-dits.");
      expect(html).toContain("save a PNG with its data sources credited or copy a short link that opens back to the same 3D angle, sunlight hour and layer state.");
      expect(html).toContain('href="/?lang=en">Open the map</a>');
    }
    const sources=html.split('id="sources"')[1]?.split('</table>')[0];
    expect(sources).toContain('Geographical Indications of Australia, © Wine Australia');
    expect(sources).toContain('Geological Survey of South Australia · SARIG SA Geology 1:100,000');
    expect(sources).toContain({fr:'(GI)',it:'(GI)',es:'(GI)',ko:'지리적 표시(GI)',en:'geographical indication (GI)',ja:'地理的表示（GI）'}[lang]);
    expect(sources).toContain({fr:'Adelaide Hills et de McLaren Vale',it:'Adelaide Hills e McLaren Vale',es:'Adelaide Hills y McLaren Vale',ko:'애들레이드 힐스와 맥라렌 베일',en:'Adelaide Hills and McLaren Vale',ja:'アデレード・ヒルズとマクラーレン・ヴェイル'}[lang]);
  }
  for(const g of LISTED_REGION_GUIDES) expect(html).toContain(`href="${guidePath(lang,g.slug)}"`);
  // Rendering in another language must not leak into later renders.
  expect(getLocale()).toBe('ko');
 });
 it('links the homepage shell to the guides for crawlers',()=>{
  const html=pageHTML(shell,'/');
  for(const g of LISTED_REGION_GUIDES) expect(html).toContain(`<a href="${guidePath('en',g.slug)}">`);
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
  expect(SITEMAP_PATHS).toContain('/terms');
  expect(SITEMAP_PATHS).toContain('/refund');
  expect(SITEMAP_PATHS).toContain('/contact');
  expect(SITEMAP_PATHS).toContain('/releases');
  for(const id of ['guide','about','privacy','terms','refund','contact','releases']) expect(SITEMAP_PATHS).not.toContain(`/en/${id}`);
  for(const path of INFO_PATHS) expect(SITEMAP_PATHS).toContain(path);
  for(const region of ['bordeaux','champagne','rhone','sonoma','willamette-valley','alsace','etna','priorat']) expect(SITEMAP_PATHS).toContain(`/en/regions/${region}`);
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
  for(const l of ['fr','it','es','ja','ko']) expect(html).toContain(`hreflang="${l}" href="https://winegis.com/${l}/guide"`);
  expect(html).toContain('<link rel="canonical" href="https://winegis.com/guide" />');
  expect(html).not.toMatch(/noindex/);
 });
});

import {ALL_GUIDES, SITEMAP_GUIDE_PATHS, GUIDE_LANGUAGES, REGION_GUIDES} from './src/pages/regionGuides';
import {REGIONS} from './src/regions';
import {BUNDLED_FOCUS_UNITS, readDeepLink, resolveFocus} from './src/deeplink';
import {ORIGIN_CATALOG} from './src/origins';
import {QUALITY, mappedAreas, shortfalls} from './guideQuality';
import {alternatePaths, sitemapXML} from './seo';
describe('every map region has a guide, and thin ones are held back (#12)',()=>{
 const shell='<html lang="ko"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
 it('covers every region the map offers',()=>{
  const covered=new Set(REGION_GUIDES.map(g=>g.region));
  expect(Object.keys(REGIONS).filter(id=>!covered.has(id))).toEqual([]);
  for(const g of REGION_GUIDES) expect(Object.hasOwn(REGIONS,g.region)).toBe(true);
 });
 it('holds exactly the guides that miss the quality bar',()=>{
  for(const g of REGION_GUIDES) expect({slug:g.slug,hold:g.hold??''}).toEqual({slug:g.slug,hold:shortfalls(g).join(',')});
  // Madeira's three origins share one outline and have no sub-regions. New Zealand and South Africa show names only.
  expect(REGION_GUIDES.filter(g=>g.hold).map(g=>g.slug)).toEqual(['madeira','marlborough','central-otago','hawkes-bay','new-zealand','stellenbosch','swartland','walker-bay','south-africa']);
 });
 it('indexes the approved German and Italian regions with few outlines in every language',()=>{
  const xml=sitemapXML();
  for(const slug of ['mosel','pfalz','rheinhessen','nahe','ahr','rheingau','baden','franken',
   'bolgheri','montalcino','conegliano-valdobbiadene','franciacorta','soave','montepulciano']) for(const lang of GUIDE_LANGUAGES){
   const path=guidePath(lang,slug);
   const html=pageHTML(shell,path);
   expect(html,path).not.toMatch(/noindex/);
   expect(html,path).toContain(`hreflang="${lang}" href="https://winegis.com${path}"`);
   expect(xml,path).toContain(`<loc>https://winegis.com${path}</loc>`);
  }
 });
 it('links Rías Baixas and every subzone to its own mapped feature and checks their copy before indexing',()=>{
  const units=ORIGIN_CATALOG.units.filter(u=>u.origin_id==='rias-baixas');
  expect(units).toHaveLength(5);
  for(const id of ['rias-baixas', ...units.map(u=>u.id)]) {
   const g=ALL_GUIDES.find(g=>g.item?.id===id)!;
   expect(g.hold??'',id).toBe(shortfalls(g).join(','));
   for(const lang of GUIDE_LANGUAGES){
    const link=readDeepLink('/',guideMapHref(lang,g).slice(1));
    expect(link).toMatchObject({region:'galicia',lang,focus:id});
    expect(resolveFocus(link.focus!,link.region,BUNDLED_FOCUS_UNITS)).toMatchObject({
     status:'found',unit:{kind:id==='rias-baixas'?'origin':'origin-unit',id},
    });
   }
  }
 });
 it('counts mapped areas from repository data and states what it cannot count',()=>{
  expect(mappedAreas('alsace')).toBe(66);
  expect(mappedAreas('loire')).toBe(32);
  expect(mappedAreas('provence')).toBe(6);
  expect(mappedAreas('languedoc')).toBe(16);
  expect(mappedAreas('sud-ouest')).toBe(9);
  expect(mappedAreas('roussillon')).toBe(8);
  expect(mappedAreas('barbaresco')).toBe(66);
  expect(mappedAreas('barossa')).toBe(3);
  expect(mappedAreas('adelaide-hills')).toBe(2);
  expect(mappedAreas('hunter')).toBe(3);
  expect(mappedAreas('mclaren-vale')).toBe(1);
  expect(mappedAreas('margaret-river')).toBe(1);
  expect(mappedAreas('yarra-valley')).toBe(1);
  expect(mappedAreas('tasmania')).toBe(1);
  expect(mappedAreas('great-southern')).toBe(5);
  expect(mappedAreas('etna')).toBe(18);
  expect(mappedAreas('chianti-classico')).toBe(11);
  expect(mappedAreas('bolgheri')).toBe(2);
  expect(mappedAreas('montalcino')).toBe(2);
  expect(mappedAreas('soave')).toBe(1);
  expect(mappedAreas('priorat')).toBe(12);
  expect(mappedAreas('ribera')).toBeGreaterThanOrEqual(QUALITY.minMappedAreas);
  expect(mappedAreas('rioja')).toBe(140);
  expect(mappedAreas('galicia')).toBe(15);
  expect(mappedAreas('bordeaux')).toBeNull();
 });
 it('lists the sitemap as one URL per language for every guide without a hold',()=>{
  const listed=ALL_GUIDES.filter(g=>!g.hold);
  expect(SITEMAP_GUIDE_PATHS).toHaveLength(listed.length*GUIDE_LANGUAGES.length);
  expect(SITEMAP_PATHS).toHaveLength(1+GUIDE_LANGUAGES.length+INFO_PATHS.length+listed.length*GUIDE_LANGUAGES.length);
  for(const g of ALL_GUIDES.filter(g=>g.hold)) for(const l of GUIDE_LANGUAGES) expect(SITEMAP_PATHS).not.toContain(guidePath(l,g.slug));
  const xml=sitemapXML();
  for(const lang of GUIDE_LANGUAGES) expect(xml).toContain(`<loc>https://winegis.com/${lang}/regions/galicia</loc>`);
  expect(xml.match(/<loc>/g)).toHaveLength(SITEMAP_PATHS.length);
 });
 it('keeps sitemap hreflang identical to the page markup',()=>{
  const entries=new Map(sitemapXML().split('<url><loc>').slice(1).map(entry=>[entry.slice(0,entry.indexOf('</loc>')),entry]));
  for(const path of SITEMAP_PATHS){
   const html=pageHTML(shell,path);
   const fromPage=[...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map(m=>`${m[1]} ${m[2]}`);
   const entry=entries.get(`https://winegis.com${path}`)!;
   const fromSitemap=[...entry.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map(m=>`${m[1]} ${m[2]}`);
   expect(fromSitemap,path).toEqual(fromPage);
   expect(fromPage.length,path).toBeGreaterThan(0);
   // hreflang is reciprocal: every alternate lists the same set, and the page itself is among them.
   expect(fromPage).toContain(`${findGuide(path)?.lang??findInfoPage(path)?.lang??businessLang(path)??'en'} https://winegis.com${path}`);
   for(const [,href] of alternatePaths(path)) expect(alternatePaths(href).map(([l,p])=>`${l} ${p}`)).toEqual(alternatePaths(path).map(([l,p])=>`${l} ${p}`));
  }
 });
 it('gives the homepage self-referencing hreflang',()=>{
  const html=pageHTML(shell,'/');
  expect(html).toContain('hreflang="en" href="https://winegis.com/"');
  expect(html).toContain('hreflang="x-default" href="https://winegis.com/"');
  expect(html.match(/rel="canonical"/g)).toHaveLength(1);
 });
 it('keeps held pages out of every list and every listed page indexable',()=>{
  const listed=SITEMAP_PATHS.map(path=>({path,html:pageHTML(shell,path)}));
  for(const path of GUIDE_PATHS){
   const {guide}=findGuide(path)!;
   if(guide.hold) for(const other of listed) expect(other.html,`${other.path} must not link ${path}`).not.toContain(`<a href="${path}"`);
   else expect(pageHTML(shell,path)).not.toMatch(/noindex/);
  }
 },30000);
 it('reaches every sitemap URL from the homepage by internal links',()=>{
  const seen=new Set<string>(['/']),queue=['/'];
  while(queue.length){
   const html=pageHTML(shell,queue.shift()!);
   for(const m of html.matchAll(/<a [^>]*href="(\/[^"?#]*)[^"]*"/g)){
    const target=m[1]==='/'?'/':m[1].replace(/\/$/,'');
    if(!seen.has(target)&&(SITEMAP_PATHS.includes(target)||GUIDE_PATHS.includes(target))){seen.add(target);queue.push(target);}
   }
  }
  expect(SITEMAP_PATHS.filter(p=>!seen.has(p))).toEqual([]);
  for(const g of ALL_GUIDES.filter(g=>g.hold)) for(const l of GUIDE_LANGUAGES) expect(seen.has(guidePath(l,g.slug))).toBe(false);
 });
 it('links each guide to its own region guide first',()=>{
  const html=pageHTML(shell,'/en/regions/meursault');
  expect(html.indexOf('href="/en/regions/burgundy"')).toBeGreaterThan(-1);
  expect(html).toContain('href="/en/regions/gevrey-chambertin"');
  expect(pageHTML(shell,'/en/regions/etna')).not.toContain('href="/en/regions/meursault"');
 });
});

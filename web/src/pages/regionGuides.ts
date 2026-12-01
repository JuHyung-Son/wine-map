import entities from './entityGuides.json';

export const GUIDE_LANGUAGES = ['ko', 'en', 'ja'] as const;
export type GuideLanguage = typeof GUIDE_LANGUAGES[number];
export const REGION_GUIDES = [
  {slug:'burgundy', label:'부르고뉴 와인 지도', region:'burgundy', sources:[
    {name:'BIVB · Appellation classification', url:'https://www.vins-bourgogne.fr/plan-de-site/classification-des-appellations,2314,12208.html'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
  ]},
  {slug:'barolo', label:'바롤로 와인 지도', region:'barolo', sources:[
    {name:'Consorzio · Barolo DOCG', url:'https://www.langhevini.it/en/le-denominazioni-tutelate-dal-consorzio/barolo-docg/'},
  ]},
  {slug:'napa-valley', reviewed:'2026-10-28', label:'나파 밸리 와인 지도', region:'napa', sources:[
    {name:'Opus One · Official address', url:'https://www.opusonewinery.com/contact/'},
    {name:'Aubert · Official address', url:'https://www.aubertwines.com/contact/'},
    {name:'Far Niente · Official address', url:'https://farniente.com/contact-us'},
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'Napa Valley Vintners · Nested AVAs', url:'https://wine.napavintners.com/articles/the-evolution-of-napa-valley-s-nested-avas--291'},
  ]},
  // #12: map regions with enough mapped data for a standalone guide.
  {slug:'bordeaux', reviewed:'2026-11-30', label:'보르도 와인 지도', region:'bordeaux', sources:[
    {name:'Bordeaux Wine Council · Classifications', url:'https://www.bordeaux.com/en/classifications/'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
  ]},
  {slug:'champagne', reviewed:'2026-11-30', label:'샹파뉴 와인 지도', region:'champagne', sources:[
    {name:'Comité Champagne · The Champagne region', url:'https://www.champagne.fr/en/about-champagne/a-great-blended-wine/the-champagne-region'},
    {name:'Etalab · Cadastre (PCI)', url:'https://cadastre.data.gouv.fr/'},
  ]},
  {slug:'rhone', reviewed:'2026-11-30', label:'론 와인 지도', region:'rhone', sources:[
    {name:'Inter Rhône · Côtes du Rhône Villages', url:'https://www.vins-rhone.com/en/aoc-cotes-du-rhone-villages'},
    {name:'INAO · Vineyard parcel boundaries', url:'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'},
  ]},
  {slug:'sonoma', reviewed:'2026-11-30', label:'소노마 와인 지도', region:'sonoma', sources:[
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'eCFR · 27 CFR Part 9 Subpart C', url:'https://www.ecfr.gov/current/title-27/chapter-I/subchapter-A/part-9/subpart-C'},
  ]},
  {slug:'willamette-valley', reviewed:'2026-11-30', label:'윌래밋 밸리 와인 지도', region:'willamette', sources:[
    {name:'TTB · AVA Map Explorer', url:'https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer'},
    {name:'eCFR · 27 CFR 9.90 Willamette Valley', url:'https://www.ecfr.gov/current/title-27/section-9.90'},
  ]},
] as const;
export type RegionGuide = {slug:string; label:string; region:string; sources:readonly {name:string;url:string}[]; reviewed?:string; item?:{kind:string;id:string}};
export const ALL_GUIDES: readonly RegionGuide[] = [...REGION_GUIDES, ...entities];
export const guidePath = (lang:GuideLanguage, slug:RegionGuide['slug']) => `/${lang}/${ALL_GUIDES.find(g=>g.slug===slug)?.item?.kind==='producer'?'producers':'regions'}/${slug}`;
export const GUIDE_PATHS = GUIDE_LANGUAGES.flatMap(lang => ALL_GUIDES.map(g => guidePath(lang,g.slug)));
export function findGuide(path:string) {
  for (const lang of GUIDE_LANGUAGES) for (const guide of ALL_GUIDES) {
    if (path === guidePath(lang,guide.slug)) return {lang,guide};
  }
  return null;
}

export function guideMapHref(lang:GuideLanguage, guide:RegionGuide) {
  const params=new URLSearchParams({lang,region:guide.region});
  if(guide.item){params.set("kind",guide.item.kind);params.set("id",guide.item.id);}
  return `/?${params}`;
}

/** Map-free pages with a static, language-specific URL (#2). English is the default at the unprefixed path (x-default); Korean and Japanese use /{lang}/…. */
export const INFO_PAGES = ['guide', 'about', 'privacy', 'contact', 'releases'] as const;
export type InfoPage = typeof INFO_PAGES[number];
export const infoPath = (lang:GuideLanguage, id:InfoPage) => lang === 'en' ? `/${id}` : `/${lang}/${id}`;
export const INFO_PATHS = GUIDE_LANGUAGES.flatMap(lang => INFO_PAGES.map(id => infoPath(lang,id)));
export function findInfoPage(path:string) {
  for (const lang of GUIDE_LANGUAGES) for (const id of INFO_PAGES) if (path === infoPath(lang,id)) return {lang,id};
  return null;
}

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

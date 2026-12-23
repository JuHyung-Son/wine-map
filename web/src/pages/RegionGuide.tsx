import type { ReactNode } from 'react';
import ko from '../locales/regionGuides.ko.json';
import en from '../locales/regionGuides.en.json';
import ja from '../locales/regionGuides.ja.json';
import fr from '../locales/regionGuides.fr.json';
import it from '../locales/regionGuides.it.json';
import es from '../locales/regionGuides.es.json';
import { LANGUAGES } from '../locale';
import { GUIDE_LANGUAGES, LISTED_GUIDES, relatedGuides, guidePath, guideMapHref, type GuideLanguage, type RegionGuide as Guide } from './regionGuides';
import { PageHeaderNav } from './PageHeaderNav';
import { StaticFooter } from './StaticFooter';

import entityKo from '../locales/entityGuides.ko.json';
import entityEn from '../locales/entityGuides.en.json';
import entityJa from '../locales/entityGuides.ja.json';
import entityFr from '../locales/entityGuides.fr.json';
import entityIt from '../locales/entityGuides.it.json';
import entityEs from '../locales/entityGuides.es.json';
/** Use kind 'guide' for a guide slug. Inline links match names in paragraph order. */
export type GuideLink = {name:string; kind:string; id:string; inline?:boolean};
export type GuideFaq = {q:string; a:string};
export type GuideCopy = {title:string; /** Heading on the page when it should differ from the <title> text. */ h1?:string; description:string; intro:string; searchTip?:string; sections:{title:string; text:string; links?:GuideLink[]}[]; limitations:string; faq?:GuideFaq[]};
export const guideCatalogs = {
 ko:{...ko,regions:{...ko.regions,...entityKo} as Record<string,GuideCopy>},
 en:{...en,regions:{...en.regions,...entityEn} as Record<string,GuideCopy>},
 ja:{...ja,regions:{...ja.regions,...entityJa} as Record<string,GuideCopy>},
 fr:{...fr,regions:{...fr.regions,...entityFr} as Record<string,GuideCopy>},
 it:{...it,regions:{...it.regions,...entityIt} as Record<string,GuideCopy>},
 es:{...es,regions:{...es.regions,...entityEs} as Record<string,GuideCopy>},
};
/** Where a section link goes: its guide page when it has one, otherwise the map opened on that item. Null for a guide that is not listed. */
export function guideLinkHref(lang:GuideLanguage, guide:Guide, link:GuideLink) {
  if (link.kind==='guide') return LISTED_GUIDES.some(g=>g.slug===link.id) ? guidePath(lang,link.id) : null;
  const own=LISTED_GUIDES.find(g=>g.item?.kind===link.kind && g.item.id===link.id);
  return own ? guidePath(lang,own.slug) : guideMapHref(lang,{...guide,item:{kind:link.kind,id:link.id}});
}
export function RegionGuide({lang,guide}:{lang:GuideLanguage;guide:Guide}) {
  const {common:c,regions}=guideCatalogs[lang], copy=regions[guide.slug];
  const mapHref=guideMapHref(lang,guide);
  return <div className="page region-guide">
    <a className="region-skip" href="#content">{c.skip}</a>
    <header className="page-top">
      <a className="brand" href={`/?lang=${lang}`}><img className="mark" src="/brand/winegis-mark.svg" width="32" height="32" alt=""/>WineGIS<span className="brand-tag">{c.map}</span></a>
      <PageHeaderNav current="guide" mapHref={mapHref}/>
      <nav aria-label={c.language}>{GUIDE_LANGUAGES.map(l=><a key={l} href={guidePath(l,guide.slug)} hrefLang={l} lang={l} aria-current={lang===l?'page':undefined}>{LANGUAGES[l]}</a>)}</nav>
    </header>
    <main id="content" className="page-body">
      <h1>{copy.h1 ?? copy.title}</h1>
      <p className="lead">{copy.intro}</p>
      {copy.searchTip && <p>{copy.searchTip}</p>}
      <a className="region-map-link" href={mapHref}>{c.open}<span aria-hidden="true"> →</span></a>
      {copy.sections.map(({title,text,links})=>{
        const paragraph: ReactNode[] = [];
        const list: ReactNode[] = [];
        let offset = 0;
        for (const link of links ?? []) {
          const href = guideLinkHref(lang,guide,link);
          if (!href) continue;
          const key = `${link.kind}:${link.id}`;
          const start = link.inline ? text.indexOf(link.name,offset) : -1;
          if (start < 0) {
            list.push(<li key={key}><a href={href}>{link.name}</a></li>);
          } else {
            paragraph.push(text.slice(offset,start), <a key={key} href={href}>{link.name}</a>);
            offset = start + link.name.length;
          }
        }
        return <section key={title}>
          <h2>{title}</h2>
          <p>{paragraph}{text.slice(offset)}</p>
          {list.length > 0 && <ul className="region-links">{list}</ul>}
        </section>;
      })}
      <section><h2>{c.explore}</h2><ol>{c.steps.map(step=><li key={step}>{step}</li>)}</ol></section>
      <section><h2>{c.limits}</h2><p>{copy.limitations}</p></section>
      {copy.faq && copy.faq.length>0 && <section><h2>{c.faq}</h2><dl className="region-faq">{copy.faq.map(item=><div key={item.q}><dt>{item.q}</dt><dd>{item.a}</dd></div>)}</dl></section>}
      <nav aria-label={c.related}><h2>{c.related}</h2><ul>{relatedGuides(guide).map(g=><li key={g.slug}><a href={guidePath(lang,g.slug)}>{regions[g.slug].title}</a></li>)}</ul></nav>
      <section><h2>{c.sources}</h2><ul>{guide.sources.map(source=><li key={source.url}><a href={source.url}>{source.name}</a></li>)}</ul><p>{c.reviewed}: <time dateTime={guide.reviewed ?? '2026-10-27'}>{guide.reviewed ?? '2026-10-27'}</time></p></section>
    </main>
    <StaticFooter lang={lang} common={c} mapHref={mapHref}/>
  </div>;
}

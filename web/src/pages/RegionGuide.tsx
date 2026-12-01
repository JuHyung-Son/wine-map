import ko from '../locales/regionGuides.ko.json';
import en from '../locales/regionGuides.en.json';
import ja from '../locales/regionGuides.ja.json';
import { LANGUAGES } from '../locale';
import { GUIDE_LANGUAGES, ALL_GUIDES, guidePath, guideMapHref, infoPath, type GuideLanguage, type RegionGuide as Guide } from './regionGuides';

import entityKo from '../locales/entityGuides.ko.json';
import entityEn from '../locales/entityGuides.en.json';
import entityJa from '../locales/entityGuides.ja.json';
type GuideCopy = typeof ko.regions.burgundy;
export const guideCatalogs = {
 ko:{...ko,regions:{...ko.regions,...entityKo} as Record<string,GuideCopy>},
 en:{...en,regions:{...en.regions,...entityEn} as Record<string,GuideCopy>},
 ja:{...ja,regions:{...ja.regions,...entityJa} as Record<string,GuideCopy>},
};
export function RegionGuide({lang,guide}:{lang:GuideLanguage;guide:Guide}) {
  const {common:c,regions}=guideCatalogs[lang], copy=regions[guide.slug];
  const mapHref=guideMapHref(lang,guide);
  return <div className="page region-guide">
    <a className="region-skip" href="#content">{c.skip}</a>
    <header className="page-top">
      <a className="brand" href={`/?lang=${lang}`}><img className="mark" src="/brand/winegis-mark.png" width="32" height="32" alt=""/>WineGIS<span className="brand-tag">{c.map}</span></a>
      <nav aria-label={c.language}>{GUIDE_LANGUAGES.map(l=><a key={l} href={guidePath(l,guide.slug)} hrefLang={l} lang={l} aria-current={lang===l?'page':undefined}>{LANGUAGES[l]}</a>)}</nav>
    </header>
    <main id="content" className="page-body">
      <h1>{copy.title}</h1>
      <p className="lead">{copy.intro}</p>
      <a className="region-map-link" href={mapHref}>{c.open}<span aria-hidden="true"> →</span></a>
      {copy.sections.map(section=><section key={section.title}><h2>{section.title}</h2><p>{section.text}</p></section>)}
      <section><h2>{c.explore}</h2><ol>{c.steps.map(step=><li key={step}>{step}</li>)}</ol></section>
      <section><h2>{c.limits}</h2><p>{copy.limitations}</p></section>
      <nav aria-label={c.related}><h2>{c.related}</h2><ul>{ALL_GUIDES.filter(g=>g.slug!==guide.slug && (!guide.item || g.region===guide.region || !g.item)).slice(0,guide.item?8:ALL_GUIDES.length).map(g=><li key={g.slug}><a href={guidePath(lang,g.slug)}>{regions[g.slug].title}</a></li>)}</ul></nav>
      <section><h2>{c.sources}</h2><ul>{guide.sources.map(source=><li key={source.url}><a href={source.url}>{source.name}</a></li>)}</ul><p>{c.reviewed}: <time dateTime={guide.reviewed ?? '2026-10-27'}>{guide.reviewed ?? '2026-10-27'}</time></p></section>
    </main>
    <footer className="site-foot"><p><b>WineGIS</b> · {c.map}</p><nav><a href={mapHref}>{c.map}</a><a href={infoPath(lang,'guide')}>{c.guide}</a><a href={infoPath(lang,'about')}>{c.about}</a><a href={infoPath(lang,'contact')}>{c.contact}</a><a href={infoPath(lang,'privacy')}>{c.privacy}</a></nav><p>{c.disclaimer}</p></footer>
  </div>;
}

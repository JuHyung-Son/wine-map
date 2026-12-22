import { LANGUAGES } from '../locale';
import { BRAND } from '../brand';
import { guideCatalogs } from './RegionGuide';
import { GUIDE_LANGUAGES, LISTED_REGION_GUIDES, LISTED_ENTITY_GUIDES, LISTED_GUIDES, guidePath, infoPath, type GuideLanguage, type InfoPage } from './regionGuides';
import { About, Guide, RiverMapExamples } from './InfoContent';
import { Privacy } from './Privacy';
import { Contact } from './Contact';
import { Releases } from './Releases';
import { PageHeaderNav } from './PageHeaderNav';

/**
 * Static HTML for unprefixed English info pages and /{ko,ja}/… equivalents. Rendered at build time with the
 * module locale set to `lang`, so the copy matches the URL without client JS.
 */
export function StaticInfoPage({lang,id}:{lang:GuideLanguage;id:InfoPage}) {
  const {common:c,regions}=guideCatalogs[lang];
  const map=`/?lang=${lang}`;
  return <div className="page">
    <a className="region-skip" href="#content">{c.skip}</a>
    <header className="page-top">
      <a className="brand" href={map}><img className="mark" src="/brand/winegis-mark.svg" width="32" height="32" alt=""/>{BRAND.name}<span className="brand-tag">{c.map}</span></a>
      <PageHeaderNav current={id}/>
      <nav aria-label={c.language}>{GUIDE_LANGUAGES.map(l=><a key={l} href={infoPath(l,id)} hrefLang={l} lang={l} aria-current={lang===l?'page':undefined}>{LANGUAGES[l]}</a>)}</nav>
    </header>
    <main id="content" className="page-body">
      {id==='guide' ? <Guide/> : id==='about' ? <About/> : id==='privacy' ? <Privacy/> : id==='contact' ? <Contact/> : <Releases/>}
      <nav aria-label={c.guides}><h2>{c.guides}</h2><ul>{LISTED_GUIDES.map(g=><li key={g.slug}><a href={guidePath(lang,g.slug)}>{regions[g.slug].title}</a></li>)}</ul></nav>
    </main>
    <footer className="site-foot"><p><b>{BRAND.name}</b> · {c.map}</p><nav><a href={map}>{c.map}</a><a href={infoPath(lang,'guide')}>{c.guide}</a><a href={infoPath(lang,'about')}>{c.about}</a><a href={infoPath(lang,'contact')}>{c.contact}</a><a href={infoPath(lang,'releases')}>{c.releases}</a><a href={infoPath(lang,'privacy')}>{c.privacy}</a><a href="/business" lang="en">For business</a></nav><p>{c.disclaimer}</p></footer>
  </div>;
}

/**
 * Crawlable links placed inside #root of the map shell. React replaces them when the
 * app mounts; until then (and for crawlers reading raw HTML) they lead to the guides.
 * Keep it free of <div>: seo.ts resets #root with a non-greedy match up to the first </div>.
 */
export function HomeLinks() {
  const lang:GuideLanguage='en', {common:c,regions}=guideCatalogs[lang];
  return <section className="boot-links">
    <p><b>{BRAND.name}</b> · {c.map}</p>
    <RiverMapExamples/>
    <nav aria-label={c.guides}>
      <ul>{LISTED_REGION_GUIDES.map(g=><li key={g.slug}><a href={guidePath(lang,g.slug)}>{regions[g.slug].title}</a></li>)}</ul>
      <ul>{LISTED_ENTITY_GUIDES.map(g=><li key={g.slug}><a href={guidePath(lang,g.slug)}>{regions[g.slug].title}</a></li>)}</ul>
      <ul>
        <li><a href={infoPath(lang,'guide')}>{c.guide}</a></li>
        <li><a href={infoPath(lang,'about')}>{c.about}</a></li>
        {GUIDE_LANGUAGES.filter(l=>l!==lang).map(l=><li key={l}><a href={infoPath(l,'guide')} hrefLang={l} lang={l}>{LANGUAGES[l]}</a></li>)}
      </ul>
    </nav>
  </section>;
}

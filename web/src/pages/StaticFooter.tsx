import { BRAND, businessHref } from '../brand';
import { translate } from '../locale';
import type en from '../locales/regionGuides.en.json';
import { infoPath, type GuideLanguage } from './regionGuides';

/** The one footer of the static info pages and region guides. */
export function StaticFooter({lang,common:c,mapHref}:{lang:GuideLanguage;common:typeof en.common;mapHref:string}) {
  return <footer className="site-foot"><p><b>{BRAND.name}</b> · {c.map}</p><nav><a href={mapHref}>{c.map}</a><a href={infoPath(lang,'guide')}>{c.guide}</a><a href={infoPath(lang,'about')}>{c.about}</a><a href={infoPath(lang,'contact')}>{c.contact}</a><a href={infoPath(lang,'releases')}>{c.releases}</a><a href={infoPath(lang,'privacy')}>{c.privacy}</a><a href={infoPath(lang,'terms')}>{c.terms}</a><a href={infoPath(lang,'refund')}>{c.refund}</a><a href={businessHref(lang)}>{translate("비즈니스")}</a></nav><p>{c.disclaimer}</p></footer>;
}

import { Fragment } from "react";
import { translate, useLocale } from "../locale";
import { ORIGINS } from "../origins";
import type { RegionConfig } from "../regions";

export function LabelGuides({ info, originId }: { info: RegionConfig["originInfo"]; originId?: string }) {
  const locale = useLocale();
  if (!info || !("labelGuides" in info)) return null;
  const guides = info.labelGuides.filter(g => !originId || g.origin_id === originId);
  return guides.map(guide => (
    <details className="place-sec origin-terms label-guide" key={guide.origin_id}>
      <summary>{translate("라벨 읽기")} · {ORIGINS[guide.origin_id].name}</summary>
      <dl>
        {guide.rules.map(rule => (
          <Fragment key={rule.term}>
            <dt>{rule.term}</dt>
            <dd>
              <p>{rule[locale]}</p>
              <small><a href={`${guide.source}#page=${rule.page}`} target="_blank" rel="noreferrer">
                {translate("공식 규정 원문")} · {guide.edition}
              </a></small>
            </dd>
          </Fragment>
        ))}
      </dl>
    </details>
  ));
}

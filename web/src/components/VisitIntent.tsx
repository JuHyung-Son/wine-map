import { useState } from "react";
import { track } from "../analytics";
import { translate, useLocale } from "../locale";
import type { RegionConfig } from "../regions";
import { visitContactHref, visitIntentParams } from "../visitIntent";

/** A secondary control on the region panel. It records interest and explains that no guide exists yet. */
export function VisitIntent({ config }: { config: Pick<RegionConfig, "id" | "name"> }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <section className="place-sec visit-intent" data-visit-intent="open">
        <p className="note" role="status">
          {translate("여행 안내는 준비 중입니다. 이 산지 안내가 준비되면 알려 드릴까요?")}{" "}
          <a href={visitContactHref(locale, config.id)}>{translate("준비되면 알려 주세요")}</a>
        </p>
      </section>
    );
  }
  return (
    <section className="place-sec visit-intent" data-visit-intent="closed">
      <button
        type="button"
        className="btn"
        onClick={() => {
          track("visit_intent_click", visitIntentParams(config));
          setOpen(true);
        }}
      >
        {translate("이 산지 방문하기")}
      </button>
    </section>
  );
}

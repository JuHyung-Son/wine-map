import type { RegionConfig } from "../regions";
import { translate, useLocale } from "../locale";
import { Close, PanelShell } from "./ExtraPanel";

export function TerroirPanel({ data, id, ...shell }: {
  data: NonNullable<RegionConfig["terroir"]>; id: string;
  collapsed: boolean; onClose: () => void; onToggle: () => void;
}) {
  const locale = useLocale();
  const place = data.places[id];
  if (!place) return null;
  return <PanelShell label="테루아" {...shell}>
    <header className="place-head"><h2>{place.name}</h2><Close onClose={shell.onClose}/></header>
    <section className="place-sec terroir-note">
      {place.note && <><h3>{translate("전문가 노트")}</h3><p>{place.note[locale]}</p></>}
      <a href={data.source_url} target="_blank" rel="noreferrer">{data.source}</a>
    </section>
  </PanelShell>;
}

import { businessHref } from "../brand";
import { translate, useLocale } from "../locale";

export function BusinessPill({ narrow }: { narrow: boolean }) {
  const locale = useLocale();
  return (
    <a className="business-pill" href={businessHref(locale)} title={translate("와이너리 및 수입사용 3D 지도 안내")}>
      {narrow ? translate("와이너리 · 수입사 (좁은 화면)") : translate("와이너리 · 수입사")}
    </a>
  );
}

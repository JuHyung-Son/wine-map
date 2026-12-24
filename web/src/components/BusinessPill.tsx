import { businessHref } from "../brand";
import { translate, useLocale } from "../locale";

export function BusinessPill() {
  const locale = useLocale();
  return (
    <a className="business-pill" href={businessHref(locale)} title={translate("와이너리용 3D 지도 안내")}>
      {translate("와이너리 (비즈니스 버튼)")}
    </a>
  );
}

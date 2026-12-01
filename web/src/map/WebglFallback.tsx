import { useState } from "react";
import { translate } from "../locale";

export function WebglFallback() {
  const href = location.href;
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  };
  return (
    <div className="map-webgl-fallback" role="alert">
      <div className="map-webgl-fallback-card">
        <p>{translate("이 브라우저에서는 지도를 표시할 수 없습니다. Chrome 또는 Safari에서 열어 주세요.")}</p>
        <div className="map-webgl-fallback-actions">
          <a className="map-webgl-fallback-open" href={href} target="_blank" rel="noopener noreferrer">{translate("브라우저에서 열기")}</a>
          <button type="button" className="map-webgl-fallback-copy" onClick={() => void copyLink()}>{translate("링크 복사")}</button>
        </div>
        {copy === "done" && <p role="status">{translate("링크를 복사했습니다.")}</p>}
        {copy === "failed" && <p role="status">{translate("아래 링크를 직접 복사해 주세요.")}</p>}
        <p className="map-webgl-fallback-url"><code>{href}</code></p>
      </div>
    </div>
  );
}

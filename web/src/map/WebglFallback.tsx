import { useEffect, useRef, useState } from "react";
import { track } from "../analytics";
import { translate } from "../locale";
import { externalBrowserUrl } from "./inAppBrowser";

/** How long we wait for the OS to take the page away before offering the copy fallback. */
const HANDOFF_WAIT_MS = 1500;

export function WebglFallback() {
  const href = location.href;
  const external = externalBrowserUrl(href, navigator.userAgent);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  const [handoffFailed, setHandoffFailed] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopy("done");
      track("webgl_fallback", { action: "copy", result: "success" });
    } catch {
      setCopy("failed");
      track("webgl_fallback", { action: "copy", result: "error" });
    }
  };

  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    track("webgl_fallback", { action: "open", result: "requested" });
    if (!external) return; // a normal browser: the link opens a new tab
    event.preventDefault();
    // If the page is still in front of the user shortly after, the app refused the hand-off.
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (document.visibilityState === "visible") setHandoffFailed(true);
    }, HANDOFF_WAIT_MS);
    location.href = external;
  };

  return (
    <div className="map-webgl-fallback" role="alert">
      <div className="map-webgl-fallback-card">
        <p>{translate("이 브라우저에서는 지도를 표시할 수 없습니다. Chrome 또는 Safari에서 열어 주세요.")}</p>
        {external && <p className="map-webgl-fallback-hint">{translate("앱 안의 브라우저에서는 지도를 표시하지 못할 수 있습니다. 기본 브라우저에서 열어 주세요.")}</p>}
        <div className="map-webgl-fallback-actions">
          <a className="map-webgl-fallback-open" href={href} target="_blank" rel="noopener noreferrer" onClick={open}>{translate("브라우저에서 열기")}</a>
          <button type="button" className="map-webgl-fallback-copy" onClick={() => void copyLink()}>{translate("링크 복사")}</button>
        </div>
        {handoffFailed && copy === "idle" && <p role="status">{translate("브라우저가 열리지 않으면 링크를 복사해 Chrome 또는 Safari에 붙여넣어 주세요.")}</p>}
        {copy === "done" && <p role="status">{translate("링크를 복사했습니다.")}</p>}
        {copy === "failed" && <p role="status">{translate("아래 링크를 직접 복사해 주세요.")}</p>}
        <p className="map-webgl-fallback-url"><code>{href}</code></p>
      </div>
    </div>
  );
}

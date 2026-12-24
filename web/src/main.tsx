import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { readScene, type Scene } from "./scenes";
import { getLocale, setLocale, initializeLocale, translate } from "./locale";
import { App } from "./App";
import { readDeepLink } from "./deeplink";
import { businessLang } from "./brand";
import { PAGES } from "./pages/routes";
import { findInfoPage } from "./pages/regionGuides";
import { initAnalytics, track, pinCountBucket } from "./analytics";
import { trackWebVitals } from "./webVitals";
// maplibre's CSS must precede ours (styles.css overrides its controls), so it
// is loaded here rather than with the lazily loaded MapView chunk.
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
import "./map-design.css";

// guide / about / privacy / contact load as their own chunk
const Page = lazy(() => import("./pages/Pages").then((m) => ({ default: m.Page })));
const path = location.pathname.replace(/\/+$/, "") || "/";
const info = findInfoPage(path);
const page = info?.id ?? PAGES[path];

function SharedApp() {
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState(false);
  const id = location.pathname.slice(3);
  useEffect(() => {
    const controller = new AbortController();
    track('share_open',{result:'start',link_format:'short'});
    void (async () => {
      try {
        if (!/^[A-Za-z0-9_-]{16}$/.test(id)) throw new Error('id');
        const response = await fetch('/api/shares/' + id, {signal:controller.signal});
        if (!response.ok) throw new Error('fetch');
        const data = await response.json();
        if(controller.signal.aborted) return;
        const value = typeof data.query === 'string' ? readScene(data.query) : null;
        if (!value) throw new Error('scene');
        track('share_open',{result:'success',link_format:'short',pin_count_bucket:pinCountBucket(value.annotations?.length ?? 0)});
        await setLocale(value.lang, false);
        setScene(value);
      } catch { if (!controller.signal.aborted) {track('share_open',{result:'error',link_format:'short',error_code:'share_resolve_failed'});setError(true);} }
    })();
    return () => controller.abort();
  }, [id]);
  if (error) return <main className="scene-body"><h1>{translate('공유 지도를 열 수 없습니다.')}</h1><p>{translate('링크를 확인하거나 잠시 후 다시 시도해 주세요.')}</p><button onClick={()=>location.reload()}>{translate('다시 시도')}</button><a href="/">{translate('지도 열기')}</a></main>;
  return scene ? <App incomingScene={scene}/> : <p role="status">{translate('공유 지도를 불러오는 중…')}</p>;
}

async function start() {
  const business = businessLang(path);
  if (business) {
    const { Business } = await import("./pages/Business");
    hydrateRoot(document.getElementById("root")!, <Business lang={business} />);
    return;
  }
  // /{lang}/regions/{slug}?focus=… serves the map (server), so the path language is explicit there.
  const guideLink = !info && !page ? readDeepLink(path, location.search) : {};
  if (info) {
    await setLocale(info.lang, false);
  } else if (guideLink.lang && !new URLSearchParams(location.search).has("lang")) {
    await setLocale(guideLink.lang, false);
  } else {
    try {
      await initializeLocale();
      await setLocale(getLocale(), !new URLSearchParams(location.search).has("scene") && !location.pathname.startsWith("/s/"));
    } catch (error) {
      console.error("Failed to initialize language", error);
      await setLocale("en", false);
    }
  }
  initAnalytics();
  trackWebVitals(
    page ? "info"
      : location.pathname.startsWith("/s/") ? "shared_map"
      : new URLSearchParams(location.search).get("embed") === "1" ? "embed"
      : "map",
  );
  if (!location.pathname.startsWith('/s/') && new URLSearchParams(location.search).has('scene')) {
    const value=readScene(location.search);
    track('share_open',{result:value?'success':'error',link_format:'legacy',...(value?{}:{error_code:'share_resolve_failed'})});
  }

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {page ? (
        <Suspense fallback={null}>
          <Page id={page} />
        </Suspense>
      ) : (
        location.pathname.startsWith("/s/") ? <SharedApp /> : <App />
      )}
    </StrictMode>,
  );

}
void start();

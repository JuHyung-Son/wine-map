import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PAGES } from "./pages/routes";
import { initAnalytics } from "./analytics";
import { getLocale, setLocale } from "./locale";
// maplibre's CSS must precede ours (styles.css overrides its controls), so it
// is loaded here rather than with the lazily loaded MapView chunk.
import "maplibre-gl/dist/maplibre-gl.css";
import "./styles.css";
import "./map-design.css";

// guide / about / privacy / contact load as their own chunk
const Page = lazy(() => import("./pages/Pages").then((m) => ({ default: m.Page })));
const page = PAGES[location.pathname.replace(/\/+$/, "")];
setLocale(getLocale(), !new URLSearchParams(location.search).has("scene"));
initAnalytics();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {page ? (
      <Suspense fallback={null}>
        <Page id={page} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);

import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from "web-vitals";
import { track, type PageType } from "./analytics";

/** Sends the first report of each metric for the original page load. web-vitals reports again after later tab switches and bfcache restores. */
export function trackWebVitals(pageType: PageType) {
  const sent = new Set<Metric["name"]>();
  const report = ({ name, value, rating, navigationType }: Metric) => {
    if (navigationType === "back-forward-cache" || sent.has(name)) return;
    sent.add(name);
    track("web_vitals", {
      metric_name: name,
      // CLS is a unitless score, sent as score × 1000 so it survives rounding.
      metric_value_ms: Math.round(name === "CLS" ? value * 1000 : value),
      metric_rating: rating,
      page_type: pageType,
      non_interaction: true,
    });
  };
  onLCP(report);
  onTTFB(report);
  onINP(report);
  onCLS(report);
  onFCP(report);
}

// Shared by the map and the Korean/English static landing pages.
(() => {
  if (location.hostname !== "winegis.com" || document.querySelector("script[data-google-tag]")) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  // No advertising cookies, user-data consent or remarketing without consent.
  window.gtag("consent", "default", {
    ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied"
  });
  window.gtag("set", "ads_data_redaction", true);
  window.gtag("js", new Date());
  window.gtag("config", "AW-936200760", {
    allow_ad_personalization_signals: false,
    page_location: location.origin + (location.pathname.startsWith("/s/") ? "/s/shared" : location.pathname),
    page_referrer: document.referrer ? new URL(document.referrer).origin : ""
  });
  // Static guides have no React entry point; the map configures GA in analytics.ts.
  const gaId = document.currentScript?.dataset.gaId;
  if (gaId) {
    const url = new URL(location.href);
    const query = new URLSearchParams();
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "lang"]) {
      const value = url.searchParams.get(key);
      if (value && /^[a-zA-Z0-9_-]{1,100}$/.test(value)) query.set(key, value);
    }
    window.gtag("config", gaId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname + (query.size ? "?" + query : ""),
      page_referrer: document.referrer ? new URL(document.referrer).origin : "",
      ui_language: document.documentElement.lang
    });
  }
  const script = document.createElement("script");
  script.async = true;
  script.dataset.googleTag = "";
  script.src = "https://www.googletagmanager.com/gtag/js?id=AW-936200760";
  document.head.appendChild(script);
})();

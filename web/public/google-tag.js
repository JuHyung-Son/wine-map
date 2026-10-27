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
  const script = document.createElement("script");
  script.async = true;
  script.dataset.googleTag = "";
  script.src = "https://www.googletagmanager.com/gtag/js?id=AW-936200760";
  document.head.appendChild(script);
})();

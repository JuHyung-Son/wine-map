import type { Locale } from "../locale";

const en = {
  loading: "Loading map",
  boundaries: "Map lines show wine region boundaries, not vineyards owned by this producer.",
  badge: "Custom parcel & branding setup in progress (within 48 hours)",
  unavailable: { title: "This map is not available", body: "Please contact the winery or importer who shared it with you." },
  failed: { title: "The map did not load", body: "Check your connection and try again." },
  retry: "Try again",
};

export const tenantCopy: Record<Locale, typeof en> = {
  en,
  ko: {
    loading: "지도를 불러오는 중",
    boundaries: "지도의 선은 와인 산지 경계이며, 이 생산자의 소유지를 뜻하지 않습니다.",
    badge: "맞춤 구획과 브랜딩을 준비하고 있습니다 (48시간 이내)",
    unavailable: { title: "이 지도는 볼 수 없습니다", body: "지도를 공유한 와이너리나 수입사에 문의해 주세요." },
    failed: { title: "지도를 불러오지 못했습니다", body: "연결 상태를 확인하고 다시 시도해 주세요." },
    retry: "다시 시도",
  },
  ja: {
    loading: "地図を読み込んでいます",
    boundaries: "地図の線はワイン産地の境界で、この生産者の所有地を示すものではありません。",
    badge: "専用区画とブランディングを準備しています（48時間以内）",
    unavailable: { title: "この地図は表示できません", body: "地図を共有したワイナリーまたは輸入元にお問い合わせください。" },
    failed: { title: "地図を読み込めませんでした", body: "接続を確認して、もう一度お試しください。" },
    retry: "もう一度試す",
  },
  fr: {
    loading: "Chargement de la carte",
    boundaries: "Les lignes de la carte indiquent les limites des régions viticoles, et non les vignes appartenant à ce producteur.",
    badge: "Parcelles et identité visuelle sur mesure en préparation (sous 48 heures)",
    unavailable: { title: "Cette carte n’est pas disponible", body: "Contactez le domaine ou l’importateur qui l’a partagée avec vous." },
    failed: { title: "La carte ne s’est pas chargée", body: "Vérifiez votre connexion et réessayez." },
    retry: "Réessayer",
  },
  it: {
    loading: "Caricamento della mappa",
    boundaries: "Le linee sulla mappa indicano i confini delle zone vinicole, non i vigneti di proprietà di questo produttore.",
    badge: "Parcelle e grafica personalizzate in preparazione (entro 48 ore)",
    unavailable: { title: "Questa mappa non è disponibile", body: "Contatta la cantina o l’importatore che l’ha condivisa con te." },
    failed: { title: "La mappa non si è caricata", body: "Controlla la connessione e riprova." },
    retry: "Riprova",
  },
  es: {
    loading: "Cargando el mapa",
    boundaries: "Las líneas del mapa muestran los límites de las regiones vinícolas, no los viñedos que posee este productor.",
    badge: "Parcelas e imagen de marca personalizadas en preparación (en un plazo de 48 horas)",
    unavailable: { title: "Este mapa no está disponible", body: "Ponte en contacto con la bodega o el importador que lo compartió contigo." },
    failed: { title: "El mapa no se ha cargado", body: "Comprueba la conexión e inténtalo de nuevo." },
    retry: "Reintentar",
  },
};

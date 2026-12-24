import type { ComponentId, RegionId } from "./config";
import type { Status } from "./probe";

export type MeasurementId = "home" | "terrain" | "satellite";
export type Lang = "fr" | "it" | "es" | "en" | "ja" | "ko";
/** In the order the site lists them (LANGUAGES in web/src/locale.ts). */
export const LANGS: Record<Lang, string> = { fr: "Français", it: "Italiano", es: "Español", en: "English", ja: "日本語", ko: "한국어" };

/** Also the names in alerts. */
export const COMPONENT_NAMES: Record<ComponentId, string> = {
  web: "Web App & Core API",
  tiles: "Static Terrain & Vector Tiles",
  imagery: "Satellite Imagery",
  overlays: "Dynamic Terrain Overlays",
};

interface Text {
  title: string;
  language: string;
  banner: Record<Status, string>;
  stale: string;
  noData: string;
  noDataHint: string;
  status: Record<Status, string>;
  components: Record<ComponentId, string>;
  regions: Record<RegionId, string>;
  checked: string;
  from: string;
  deployed: string;
  data: string;
  tileP95: string;
  hitRatio: string;
  imageryP95: string;
  uptime30: string;
  last24h: string;
  last30d: string;
  componentsTitle: string;
  latency: string;
  uptime90: string;
  daysAgo: string;
  today: string;
  noRecord: string;
  checks: string;
  regionsTitle: string;
  region: string;
  terrain: string;
  satellite: string;
  time: string;
  cache: string;
  shortTTL: string;
  /** Next to the title: the times are not what a visitor waits for. */
  regionsBasis: string;
  regionsNote: string;
  /** Measured by the page's script in the visitor's browser. */
  browser: {
    title: string;
    retest: string;
    target: string;
    request: string;
    targets: Record<MeasurementId, string>;
    requests: Record<MeasurementId, string>;
    measuring: string;
    failed: string;
    timedOut: string;
    note: string;
  };
  incidentsTitle: string;
  noIncidents: string;
  ongoing: string;
  minutes: string;
  method: string;
}

export const TEXT: Record<Lang, Text> = {
  fr: {
    title: "État des services WineGIS", language: "Langue",
    banner: { operational: "Tous les systèmes sont opérationnels", degraded: "Certains systèmes sont lents ou instables", outage: "Une panne est en cours" },
    stale: "Les contrôles se sont arrêtés, l’état actuel est donc inconnu",
    noData: "Aucun contrôle enregistré pour le moment", noDataHint: "Le premier contrôle commencera d’ici cinq minutes.",
    status: { operational: "Opérationnel", degraded: "Ralenti", outage: "En panne" },
    components: { web: "Application web et API principale", tiles: "Tuiles de relief et vectorielles", imagery: "Imagerie satellite", overlays: "Calques de pente et d’exposition" },
    regions: { france: "France", italy: "Italie", us: "États-Unis", portugal: "Portugal", spain: "Espagne", germany: "Allemagne", austria: "Autriche", chile: "Chili", argentina: "Argentine", australia: "Australie", "new-zealand": "Nouvelle-Zélande", "south-africa": "Afrique du Sud" },
    checked: "Dernier contrôle", from: "Point de mesure", deployed: "Version déployée", data: "Version des données",
    tileP95: "p95 de toutes les tuiles", hitRatio: "Taux de succès du cache périphérique", imageryP95: "p95 de l’imagerie", uptime30: "Disponibilité sur 30 jours",
    last24h: "Dernières 24 heures", last30d: "30 derniers jours",
    componentsTitle: "Composants", latency: "Temps de réponse sur 24 heures", uptime90: "Disponibilité sur 90 jours", daysAgo: "Il y a 90 jours", today: "Aujourd’hui",
    noRecord: "Aucune donnée", checks: " contrôles",
    regionsTitle: "Tuiles par région", region: "Région", terrain: "Relief", satellite: "Satellite", time: "Réponse", cache: "Cache", shortTTL: "Conservée en cache moins d’une heure",
    regionsBasis: "Mesuré depuis la périphérie de Cloudflare · une seule tuile",
    regionsNote: "Ces temps concernent une seule tuile chargée depuis Cloudflare, et non l’affichage complet de la carte sur votre appareil. Le TTL est la durée pendant laquelle les caches partagés conservent une tuile. Les tuiles de relief conservées moins d’une heure sont signalées par ⚠.",
    browser: {
      title: "Depuis votre navigateur", retest: "Mesurer à nouveau", target: "Mesure", request: "Requêtes",
      targets: { home: "Page d’accueil de WineGIS", terrain: "Tuiles de relief", satellite: "Tuiles satellite (Esri)" },
      requests: { home: "1 requête", terrain: "6 tuiles à la fois", satellite: "6 tuiles à la fois" },
      measuring: "Mesure en cours…", failed: "Échec de la mesure", timedOut: "Délai dépassé",
      note: "Mesuré avec votre appareil et votre connexion, sans le cache du navigateur. Pour la page d’accueil, il s’agit du délai avant la réponse ; pour les tuiles, du temps nécessaire pour recevoir les six. La première mesure inclut l’ouverture des connexions.",
    },
    incidentsTitle: "Pannes et ralentissements des 14 derniers jours", noIncidents: "Aucune panne ni aucun ralentissement détecté.", ongoing: "En cours", minutes: " min",
    method: "Mesures automatiques effectuées depuis Cloudflare toutes les cinq minutes. Les jours suivent l’heure de Corée, et les réponses lentes comptent comme du temps de disponibilité.",
  },
  it: {
    title: "Stato dei servizi WineGIS", language: "Lingua",
    banner: { operational: "Tutti i sistemi sono operativi", degraded: "Alcuni sistemi sono lenti o instabili", outage: "È in corso un’interruzione del servizio" },
    stale: "I controlli si sono fermati, quindi lo stato attuale è sconosciuto",
    noData: "Nessun controllo ancora registrato", noDataHint: "Il primo controllo inizierà entro cinque minuti.",
    status: { operational: "Operativo", degraded: "Rallentato", outage: "Non disponibile" },
    components: { web: "App web e API principale", tiles: "Tile del rilievo e vettoriali", imagery: "Immagini satellitari", overlays: "Livelli di pendenza ed esposizione" },
    regions: { france: "Francia", italy: "Italia", us: "Stati Uniti", portugal: "Portogallo", spain: "Spagna", germany: "Germania", austria: "Austria", chile: "Cile", argentina: "Argentina", australia: "Australia", "new-zealand": "Nuova Zelanda", "south-africa": "Sudafrica" },
    checked: "Ultimo controllo", from: "Punto di misurazione", deployed: "Versione distribuita", data: "Versione dei dati",
    tileP95: "p95 di tutte le tile", hitRatio: "Tasso di successo della cache edge", imageryP95: "p95 delle immagini satellitari", uptime30: "Disponibilità in 30 giorni",
    last24h: "Ultime 24 ore", last30d: "Ultimi 30 giorni",
    componentsTitle: "Componenti", latency: "Tempo di risposta in 24 ore", uptime90: "Disponibilità in 90 giorni", daysAgo: "90 giorni fa", today: "Oggi",
    noRecord: "Nessun dato", checks: " controlli",
    regionsTitle: "Tile per area", region: "Area", terrain: "Rilievo", satellite: "Satellite", time: "Risposta", cache: "Cache", shortTTL: "In cache per meno di un’ora",
    regionsBasis: "Misurato dall’edge di Cloudflare · singola tile",
    regionsNote: "Questi tempi riguardano una singola tile caricata da Cloudflare, non la visualizzazione completa della mappa sul tuo dispositivo. Il TTL indica per quanto tempo le cache condivise conservano una tile. Le tile del rilievo conservate per meno di un’ora sono contrassegnate con ⚠.",
    browser: {
      title: "Dal tuo browser", retest: "Misura di nuovo", target: "Misurazione", request: "Richieste",
      targets: { home: "Pagina iniziale di WineGIS", terrain: "Tile del rilievo", satellite: "Tile satellitari (Esri)" },
      requests: { home: "1 richiesta", terrain: "6 tile insieme", satellite: "6 tile insieme" },
      measuring: "Misurazione in corso…", failed: "Misurazione non riuscita", timedOut: "Tempo scaduto",
      note: "Misurato con il tuo dispositivo e la tua connessione, senza la cache del browser. Per la pagina iniziale è il tempo fino alla risposta; per le tile, il tempo per riceverle tutte e sei. La prima misurazione include l’apertura delle connessioni.",
    },
    incidentsTitle: "Interruzioni e rallentamenti degli ultimi 14 giorni", noIncidents: "Nessuna interruzione e nessun rallentamento rilevati.", ongoing: "In corso", minutes: " min",
    method: "Misurazioni automatiche da Cloudflare ogni cinque minuti. I giorni seguono l’ora coreana e le risposte lente contano come tempo di disponibilità.",
  },
  es: {
    title: "Estado de los servicios de WineGIS", language: "Idioma",
    banner: { operational: "Todos los sistemas funcionan con normalidad", degraded: "Algunos sistemas van lentos o son inestables", outage: "Hay una interrupción del servicio" },
    stale: "Las comprobaciones se han detenido, por lo que se desconoce el estado actual",
    noData: "Todavía no hay comprobaciones registradas", noDataHint: "La primera comprobación empezará en menos de cinco minutos.",
    status: { operational: "Operativo", degraded: "Lento", outage: "Interrumpido" },
    components: { web: "Aplicación web y API principal", tiles: "Teselas de relieve y vectoriales", imagery: "Imágenes de satélite", overlays: "Capas de pendiente y orientación" },
    regions: { france: "Francia", italy: "Italia", us: "Estados Unidos", portugal: "Portugal", spain: "España", germany: "Alemania", austria: "Austria", chile: "Chile", argentina: "Argentina", australia: "Australia", "new-zealand": "Nueva Zelanda", "south-africa": "Sudáfrica" },
    checked: "Última comprobación", from: "Punto de medición", deployed: "Versión desplegada", data: "Versión de los datos",
    tileP95: "p95 de todas las teselas", hitRatio: "Tasa de aciertos de la caché perimetral", imageryP95: "p95 de las imágenes de satélite", uptime30: "Disponibilidad en 30 días",
    last24h: "Últimas 24 horas", last30d: "Últimos 30 días",
    componentsTitle: "Componentes", latency: "Tiempo de respuesta en 24 horas", uptime90: "Disponibilidad en 90 días", daysAgo: "Hace 90 días", today: "Hoy",
    noRecord: "Sin datos", checks: " comprobaciones",
    regionsTitle: "Teselas por región", region: "Región", terrain: "Relieve", satellite: "Satélite", time: "Respuesta", cache: "Caché", shortTTL: "En caché durante menos de una hora",
    regionsBasis: "Medido desde el borde de Cloudflare · una sola tesela",
    regionsNote: "Estos tiempos corresponden a una sola tesela cargada desde Cloudflare, no a la carga completa del mapa en tu dispositivo. El TTL es el tiempo que las cachés compartidas conservan una tesela. Las teselas de relieve que se conservan menos de una hora se marcan con ⚠.",
    browser: {
      title: "Desde tu navegador", retest: "Volver a medir", target: "Medición", request: "Solicitudes",
      targets: { home: "Página de inicio de WineGIS", terrain: "Teselas de relieve", satellite: "Teselas de satélite (Esri)" },
      requests: { home: "1 solicitud", terrain: "6 teselas a la vez", satellite: "6 teselas a la vez" },
      measuring: "Midiendo…", failed: "Error de medición", timedOut: "Tiempo agotado",
      note: "Medido con tu dispositivo y tu conexión, sin la caché del navegador. En la página de inicio es el tiempo hasta la respuesta; en las teselas, el tiempo hasta recibir las seis. La primera medición incluye la apertura de las conexiones.",
    },
    incidentsTitle: "Interrupciones y ralentizaciones de los últimos 14 días", noIncidents: "No se han detectado interrupciones ni ralentizaciones.", ongoing: "En curso", minutes: " min",
    method: "Mediciones automáticas desde Cloudflare cada cinco minutos. Los días siguen la hora de Corea y las respuestas lentas cuentan como tiempo de disponibilidad.",
  },
  en: {
    title: "WineGIS service status", language: "Language",
    banner: { operational: "All systems operational", degraded: "Some systems are slow or unstable", outage: "Service outage" },
    stale: "Checks have stopped, so the current status is unknown",
    noData: "No checks recorded yet", noDataHint: "The first check starts within five minutes.",
    status: { operational: "Operational", degraded: "Degraded", outage: "Outage" },
    components: COMPONENT_NAMES,
    regions: { france: "France", italy: "Italy", us: "United States", portugal: "Portugal", spain: "Spain", germany: "Germany", austria: "Austria", chile: "Chile", argentina: "Argentina", australia: "Australia", "new-zealand": "New Zealand", "south-africa": "South Africa" },
    checked: "Last check", from: "Measured from", deployed: "Deployed", data: "Data version",
    tileP95: "Global Tile p95", hitRatio: "Edge Cache Hit Ratio", imageryP95: "Imagery p95", uptime30: "30-Day Uptime",
    last24h: "Last 24 hours", last30d: "Last 30 days",
    componentsTitle: "Components", latency: "24-hour response time", uptime90: "90-day uptime", daysAgo: "90 days ago", today: "Today",
    noRecord: "No record", checks: " checks",
    regionsTitle: "Tiles by region", region: "Region", terrain: "Terrain", satellite: "Satellite", time: "Time", cache: "Cache", shortTTL: "Cached for less than an hour",
    regionsBasis: "Measured from the Cloudflare edge · single tile",
    regionsNote: "These times are for a single tile loaded from Cloudflare, not for filling the map on your device. TTL is how long shared caches keep a tile. Terrain tiles kept for less than an hour are marked ⚠.",
    browser: {
      title: "From your browser", retest: "Re-test", target: "Measurement", request: "Requests",
      targets: { home: "WineGIS home page", terrain: "Terrain tiles", satellite: "Satellite tiles (Esri)" },
      requests: { home: "1 request", terrain: "6 tiles at once", satellite: "6 tiles at once" },
      measuring: "Measuring…", failed: "Measurement failed", timedOut: "Timed out",
      note: "Measured on your own device and network, without the browser cache. For the home page it is the time until the response arrives; for tiles, the time until all six are received. The first run includes opening the connections.",
    },
    incidentsTitle: "Outages and slowdowns, last 14 days", noIncidents: "No outages or slowdowns detected.", ongoing: "Ongoing", minutes: " min",
    method: "Measured automatically from Cloudflare every five minutes. Days follow Korean time, and slow responses count as uptime.",
  },
  ja: {
    title: "WineGIS サービス状況", language: "言語",
    banner: { operational: "すべてのシステムが正常です", degraded: "一部のシステムが遅い、または不安定です", outage: "障害が発生しています" },
    stale: "測定が停止しているため、現在の状況は不明です",
    noData: "測定記録はまだありません", noDataHint: "最初の測定は5分以内に始まります。",
    status: { operational: "正常", degraded: "遅延", outage: "障害" },
    components: { web: "ウェブアプリ・コアAPI", tiles: "地形・ベクトルタイル", imagery: "衛星画像", overlays: "傾斜・斜面方位レイヤー" },
    regions: { france: "フランス", italy: "イタリア", us: "アメリカ", portugal: "ポルトガル", spain: "スペイン", germany: "ドイツ", austria: "オーストリア", chile: "チリ", argentina: "アルゼンチン", australia: "オーストラリア", "new-zealand": "ニュージーランド", "south-africa": "南アフリカ" },
    checked: "最終確認", from: "測定地点", deployed: "デプロイ版", data: "データ版",
    tileP95: "全タイル p95", hitRatio: "エッジキャッシュヒット率", imageryP95: "衛星画像 p95", uptime30: "30日間の稼働率",
    last24h: "過去24時間", last30d: "過去30日",
    componentsTitle: "コンポーネント", latency: "24時間の応答時間", uptime90: "90日間の稼働率", daysAgo: "90日前", today: "今日",
    noRecord: "記録なし", checks: "回確認",
    regionsTitle: "地域別タイル", region: "地域", terrain: "地形", satellite: "衛星", time: "応答", cache: "キャッシュ", shortTTL: "キャッシュ保持が1時間未満です",
    regionsBasis: "Cloudflareエッジ基準・タイル1枚",
    regionsNote: "応答時間はCloudflareからタイル1枚を読み込んだ時間で、お使いの端末で地図全体が表示されるまでの時間ではありません。TTLは共有キャッシュがタイルを保持する時間です。1時間未満の地形タイルには⚠を付けます。",
    browser: {
      title: "お使いのブラウザからの実測", retest: "再測定", target: "測定項目", request: "リクエスト",
      targets: { home: "WineGISトップページ", terrain: "地形タイル", satellite: "衛星タイル（Esri）" },
      requests: { home: "1件", terrain: "6枚同時", satellite: "6枚同時" },
      measuring: "測定中…", failed: "測定に失敗しました", timedOut: "時間切れ",
      note: "お使いの端末と回線から、ブラウザのキャッシュを使わずに測定します。トップページは応答が届くまで、タイルは6枚すべてを受信するまでの時間です。初回は接続を開く時間も含みます。",
    },
    incidentsTitle: "過去14日間の障害・遅延", noIncidents: "障害や遅延は検出されていません。", ongoing: "継続中", minutes: "分",
    method: "Cloudflareから5分ごとに自動測定しています。日付は韓国時間で、応答の遅延は稼働時間に含めます。",
  },
  ko: {
    title: "WineGIS 서비스 상태", language: "언어 선택",
    banner: { operational: "모든 시스템이 정상입니다", degraded: "일부 시스템이 느리거나 불안정합니다", outage: "장애가 발생했습니다" },
    stale: "측정이 멈춰 현재 상태를 알 수 없습니다",
    noData: "아직 측정 기록이 없습니다", noDataHint: "첫 측정은 5분 안에 시작됩니다.",
    status: { operational: "정상", degraded: "지연", outage: "장애" },
    components: { web: "웹 앱·핵심 API", tiles: "지형·벡터 타일", imagery: "위성 영상", overlays: "경사도·향 레이어" },
    regions: { france: "프랑스", italy: "이탈리아", us: "미국", portugal: "포르투갈", spain: "스페인", germany: "독일", austria: "오스트리아", chile: "칠레", argentina: "아르헨티나", australia: "호주", "new-zealand": "뉴질랜드", "south-africa": "남아프리카공화국" },
    checked: "마지막 확인", from: "측정 위치", deployed: "배포 버전", data: "데이터 버전",
    tileP95: "전체 타일 p95", hitRatio: "엣지 캐시 적중률", imageryP95: "위성 영상 p95", uptime30: "30일 가동률",
    last24h: "최근 24시간", last30d: "최근 30일",
    componentsTitle: "구성 요소", latency: "24시간 응답 속도", uptime90: "90일 가동률", daysAgo: "90일 전", today: "오늘",
    noRecord: "기록 없음", checks: "회 확인",
    regionsTitle: "권역별 타일", region: "권역", terrain: "지형", satellite: "위성", time: "응답", cache: "캐시", shortTTL: "캐시 유지 시간이 1시간보다 짧습니다",
    regionsBasis: "Cloudflare 엣지 기준 · 단일 타일",
    regionsNote: "응답 시간은 Cloudflare에서 타일 한 장을 받은 시간이며, 내 기기에서 지도 화면이 모두 채워지는 시간이 아닙니다. TTL은 공유 캐시가 타일을 보관하는 시간입니다. 1시간보다 짧은 지형 타일에는 ⚠를 표시합니다.",
    browser: {
      title: "내 브라우저 실측", retest: "다시 측정", target: "측정 항목", request: "요청",
      targets: { home: "WineGIS 첫 화면", terrain: "지형 타일", satellite: "위성 타일(Esri)" },
      requests: { home: "1건", terrain: "6장 동시", satellite: "6장 동시" },
      measuring: "측정 중…", failed: "측정 실패", timedOut: "시간 초과",
      note: "지금 쓰는 기기와 네트워크에서 브라우저 캐시 없이 측정합니다. 첫 화면은 응답이 도착할 때까지, 타일은 6장을 모두 받을 때까지 걸린 시간입니다. 첫 측정에는 연결을 여는 시간이 포함됩니다.",
    },
    incidentsTitle: "최근 14일 장애·지연", noIncidents: "감지된 장애나 지연이 없습니다.", ongoing: "진행 중", minutes: "분",
    method: "Cloudflare에서 5분마다 자동으로 측정합니다. 날짜는 한국 시간 기준이며, 응답이 느린 경우는 가동 시간에 포함합니다.",
  },
};

/** ?lang=, then the supported language Accept-Language prefers most (equal weights keep header order), then English. */
export function pickLang(query: string | null, accept: string | null): Lang {
  const supported = (code: string): code is Lang => Object.hasOwn(LANGS, code);
  if (query && supported(query)) return query;
  let best: Lang = "en", bestQ = 0;
  for (const part of (accept ?? "").split(",")) {
    const [tag, ...params] = part.split(";").map((s) => s.trim().toLowerCase());
    const code = tag.split("-")[0], weight = params.find((p) => p.startsWith("q="));
    const q = weight ? Number(weight.slice(2)) : 1;
    if (supported(code) && q > bestQ) [best, bestQ] = [code, q];
  }
  return best;
}

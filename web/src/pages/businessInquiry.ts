import type { Locale } from "../locale";

export const support = "support@winegis.com";

export type BusinessLang = Locale;

type Field = {
  name: string; type: "text" | "email" | "url" | "select" | "textarea"; required?: true;
  label: Record<BusinessLang, string>; options?: Record<BusinessLang, string[]>;
};

/** Plan names with their monthly price, then the "not sure" choice. */
const plans = (price: (dollars: number) => string, unsure: string) =>
  [...[["Winery Standard", 39], ["Winery Pro", 79], ["Importer Portfolio", 99]].map(([name, dollars]) => `${name} (${price(dollars as number)})`), unsure];

const allFields: Field[] = [
  { name: "name", type: "text", required: true,
    label: { fr: "Votre nom", it: "Il tuo nome", es: "Su nombre", en: "Your name", ja: "お名前", ko: "이름" } },
  { name: "email", type: "email", required: true,
    label: { fr: "E-mail professionnel", it: "E-mail di lavoro", es: "Correo electrónico de trabajo", en: "Work email", ja: "業務用メールアドレス", ko: "업무용 이메일" } },
  { name: "company", type: "text", required: true,
    label: { fr: "Nom du domaine ou de l’importateur", it: "Nome della cantina o dell’importatore", es: "Nombre de la bodega o del importador", en: "Winery or importer name", ja: "ワイナリーまたは輸入元の名称", ko: "와이너리 또는 수입사 이름" } },
  { name: "website", type: "url",
    label: { fr: "Adresse du site web", it: "Indirizzo del sito web", es: "Dirección del sitio web", en: "Website URL", ja: "ウェブサイトのURL", ko: "웹사이트 URL" } },
  { name: "plan", type: "select",
    label: { fr: "Offre envisagée", it: "Piano di interesse", es: "Plan que le interesa", en: "Plan of interest", ja: "ご希望のプラン", ko: "관심 요금제" },
    options: {
      fr: plans(n => `${n}\u00a0$/mois`, "Je ne sais pas encore"), it: plans(n => `${n}\u00a0$/mese`, "Non lo so ancora"), es: plans(n => `${n}\u00a0$/mes`, "Aún no lo sé"),
      en: plans(n => `$${n}/mo`, "Not sure yet"), ja: plans(n => `月額$${n}`, "未定"), ko: plans(n => `$${n}/월`, "아직 모르겠어요"),
    } },
  { name: "region", type: "text", required: true,
    label: { fr: "Région viticole et pays", it: "Zona vinicola e Paese", es: "Región vinícola y país", en: "Wine region and country", ja: "ワイン産地と国", ko: "와인 산지와 국가" } },
  { name: "count", type: "select",
    label: { fr: "Nombre approximatif de vignobles ou de producteurs", it: "Numero approssimativo di vigneti o produttori", es: "Número aproximado de viñedos o productores", en: "Approximate number of vineyards or producers", ja: "畑または生産者のおおよその数", ko: "대략적인 포도밭 또는 생산자 수" },
    options: {
      fr: ["1 à 5", "6 à 20", "21 à 50", "Plus de 50"], it: ["Da 1 a 5", "Da 6 a 20", "Da 21 a 50", "Più di 50"], es: ["De 1 a 5", "De 6 a 20", "De 21 a 50", "Más de 50"],
      en: ["1 to 5", "6 to 20", "21 to 50", "50+"], ja: ["1～5", "6～20", "21～50", "50以上"], ko: ["1~5곳", "6~20곳", "21~50곳", "50곳 이상"],
    } },
  { name: "pins", type: "select",
    label: { fr: "Avez-vous des fichiers KML ou des repères Google Maps\u00a0?", it: "Hai file KML o segnaposto di Google Maps?", es: "¿Tiene archivos KML o marcadores de Google Maps?", en: "Do you have KML files or Google Maps pins?", ja: "KMLファイルやGoogleマップのピンはありますか？", ko: "KML 파일이나 Google 지도 핀이 있나요?" },
    options: {
      fr: ["Oui", "Non", "Je ne sais pas"], it: ["Sì", "No", "Non lo so"], es: ["Sí", "No", "No lo sé"],
      en: ["Yes", "No", "Not sure"], ja: ["はい", "いいえ", "わからない"], ko: ["예", "아니요", "잘 모르겠어요"],
    } },
  { name: "notes", type: "textarea",
    label: { fr: "Souhaitez-vous montrer quelque chose en particulier\u00a0?", it: "C’è qualcosa in particolare che vuoi mostrare?", es: "¿Hay algo concreto que quiera mostrar?", en: "Anything specific you want to show?", ja: "特に見せたいものはありますか？", ko: "특별히 보여주고 싶은 내용이 있나요?" } },
];

export const fields = (lang: BusinessLang) => allFields.map(({ label, options, ...field }) =>
  ({ ...field, label: label[lang], options: options?.[lang] ?? [] }));

export function businessInquiry(data: FormData, lang: BusinessLang = "en") {
  const value = (key: string) => String(data.get(key) ?? "").trim().replace(/[\r\n]+/g, " ");
  const subject = `[WineGIS Business Preview] ${value("company")}`;
  const body = fields(lang).map(({name, label}) => `${label}: ${value(name)}`).join("\r\n");
  return {
    href: `mailto:${support}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    text: `${subject}\r\n\r\n${body}`,
  };
}

export const support = "support@winegis.com";

export type BusinessLang = "en" | "ko";

type Field = {
  name: string; type: "text" | "email" | "url" | "select" | "textarea"; required?: true;
  label: Record<BusinessLang, string>; options?: Record<BusinessLang, string[]>;
};

const plans = ["Winery Standard ($39/mo)", "Winery Pro ($79/mo)", "Importer Portfolio ($99/mo)"];

const allFields: Field[] = [
  { name: "name", type: "text", required: true, label: { en: "Your name", ko: "이름" } },
  { name: "email", type: "email", required: true, label: { en: "Work email", ko: "업무용 이메일" } },
  { name: "company", type: "text", required: true, label: { en: "Winery or importer name", ko: "와이너리 또는 수입사 이름" } },
  { name: "website", type: "url", label: { en: "Website URL", ko: "웹사이트 URL" } },
  { name: "plan", type: "select", label: { en: "Plan of interest", ko: "관심 요금제" },
    options: { en: [...plans, "Not sure yet"], ko: [...plans, "아직 모르겠어요"] } },
  { name: "region", type: "text", required: true, label: { en: "Wine region and country", ko: "와인 산지와 국가" } },
  { name: "count", type: "select", label: { en: "Approximate number of vineyards or producers", ko: "대략적인 포도밭 또는 생산자 수" },
    options: { en: ["1 to 5", "6 to 20", "21 to 50", "50+"], ko: ["1~5곳", "6~20곳", "21~50곳", "50곳 이상"] } },
  { name: "pins", type: "select", label: { en: "Do you have KML files or Google Maps pins?", ko: "KML 파일이나 Google 지도 핀이 있나요?" },
    options: { en: ["Yes", "No", "Not sure"], ko: ["예", "아니요", "잘 모르겠어요"] } },
  { name: "notes", type: "textarea", label: { en: "Anything specific you want to show?", ko: "특별히 보여주고 싶은 내용이 있나요?" } },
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

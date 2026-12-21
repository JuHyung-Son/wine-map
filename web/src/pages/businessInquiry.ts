export const support = "support@winegis.com";

export const fields = [
  { name: "name", label: "Your name", type: "text", required: true },
  { name: "email", label: "Work email", type: "email", required: true },
  { name: "company", label: "Winery or importer name", type: "text", required: true },
  { name: "website", label: "Website URL", type: "url" },
  { name: "plan", label: "Plan of interest", type: "select",
    options: ["Winery Standard ($39/mo)", "Winery Pro ($79/mo)", "Importer Portfolio ($99/mo)", "Not sure yet"] },
  { name: "region", label: "Wine region and country", type: "text", required: true },
  { name: "count", label: "Approximate number of vineyards or producers", type: "select",
    options: ["1 to 5", "6 to 20", "21 to 50", "50+"] },
  { name: "pins", label: "Do you have KML files or Google Maps pins?", type: "select",
    options: ["Yes", "No", "Not sure"] },
  { name: "notes", label: "Anything specific you want to show?", type: "textarea" },
] as const;

export function businessInquiry(data: FormData) {
  const value = (key: string) => String(data.get(key) ?? "").trim().replace(/[\r\n]+/g, " ");
  const subject = `[WineGIS Business Preview] ${value("company")}`;
  const body = fields.map(({name, label}) => `${label}: ${value(name)}`).join("\r\n");
  return {
    href: `mailto:${support}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    text: `${subject}\r\n\r\n${body}`,
  };
}

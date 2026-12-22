import { expect, it } from "vitest";
import { pageHTML, SITEMAP_PATHS } from "../../seo";
import winery from "../../w/demo.html?raw";
import portfolio from "../../p/demo.html?raw";
import { previews } from "./Business";
import copy from "./businessCopy.json";
import { businessInquiry } from "./businessInquiry";

const html = pageHTML('<html><head></head><body><div id="root"></div></body></html>', "/business");

it("publishes the English preview page and pricing without draft notes", () => {
  expect(SITEMAP_PATHS).toContain("/business");
  expect(html).toContain('<link rel="canonical" href="https://winegis.com/business"');
  expect(html).toContain("<title>3D Vineyard Maps for Wineries and Importers · WineGIS</title>");
  expect(html).toContain('name="description" content="Embed a 3D map of your vineyards or wine portfolio on your website and tasting room iPad, from $39 a month with no setup fee."');
  expect(html).toContain("<h1>Show buyers the land behind your wine in 3D</h1>");
  for (const price of [39, 79, 99]) {
    expect(html).toContain(`$${price} / month`);
    expect(html).toContain(`$${price}0 / year`);
  }
  expect(html).not.toContain("<dt>Setup fee</dt>");
  expect(html.match(/<dt>Best for<\/dt>/g)).toHaveLength(3);
  expect(html).not.toContain("[need:");
  expect(html.match(/<(input|select|textarea)\b/g)).toHaveLength(9);
  expect(html.match(/ required=/g)).toHaveLength(4);
});

it("shows the proof strip, device previews, terrain views and spreadsheet workflow", () => {
  const text = html.replace(/<[^>]+>/g, "").replaceAll("&amp;", "&");
  expect(text).toContain("One 3D map, built for the screen in front of your buyer");
  expect(text).toContain("Opens straight in the browser with no app install and no login wall.");
  expect(text).toContain("Map UX built for wine terrain");
  expect(text).toContain("Update your map from a spreadsheet");
  expect(copy.proof.map(([title]) => title)).toEqual([
    "5 Countries · 33 Regions", "3,828+ Producer Pins", "$0 Setup Fee", "1-Line Embed",
  ]);
  expect(copy.places.map(([title]) => title)).toEqual(["Your website", "Tasting room iPad", "Trade tastings and reps"]);
  expect(copy.terrain.map(([title]) => title)).toEqual(["Satellite & boundaries", "Atlas terrain relief", "3D sunlight, profiles & PNG"]);
  expect(copy.steps.map(([title]) => title)).toEqual(["1. Share pins or KML", "2. Review private preview", "3. Embed and self-update"]);
  expect(html).toContain('href="/p/demo"><img src="/images/business/portfolio.svg"');
  for (const [title, caption] of [...copy.proof, ...copy.places, ...copy.terrain, ...copy.steps]) {
    expect(text).toContain(title);
    expect(text).toContain(caption);
  }
  const images = html.match(/<img [^>]*src="\/images\/business\/[^"]+\.webp"[^>]*>/g)!;
  expect(images).toHaveLength(6);
  for (const image of images) expect(image).toContain('loading="lazy"');
});

it("mounts only the winery demo until the importer tab is chosen", () => {
  expect(html.match(/<iframe /g)).toHaveLength(1);
  expect(html).toContain('src="/w/demo?embed=1"');
  expect(html).toContain('href="/w/demo"');
  expect(html).toContain('Domaine Valclair · Sample Winery');
  expect(html).not.toMatch(/singlefile/i);
  expect(html).toContain('Winery Plan</button>');
  expect(html).toContain('Importer Portfolio</button>');
  expect(html).not.toContain('/p/demo?embed=1');
});

it("links both tabs to their own unindexed preview pages", () => {
  expect(previews.map(tab => tab.path)).toEqual(["/w/demo", "/p/demo"]);
  for (const [index, page] of [winery, portfolio].entries()) {
    expect(page).toContain(previews[index].title);
    expect(page).toContain('name="robots" content="noindex, nofollow"');
    expect(SITEMAP_PATHS).not.toContain(previews[index].path);
  }
});

it("encodes the same subject and nine labeled lines for mail and clipboard", () => {
  const data = new FormData();
  data.set("company", "Château A & B + #1");
  data.set("email", "trade+eu@example.org");
  data.set("notes", "Pins?\nA & B");
  const {href, text} = businessInquiry(data);
  const url = new URL(href);
  expect(url.protocol + url.pathname).toBe("mailto:support@winegis.com");
  const subject = url.searchParams.get("subject");
  expect(subject).toBe("[WineGIS Business Preview] Château A & B + #1");
  const body = url.searchParams.get("body")!;
  expect(body.split("\r\n")).toHaveLength(9);
  expect(body).toContain("Work email: trade+eu@example.org");
  expect(body).toContain("Anything specific you want to show?: Pins? A & B");
  expect(text).toBe(subject + "\r\n\r\n" + body);
});

it("links back to the map before the page anchors", () => {
  const nav = html.match(/<nav aria-label="Business">(.*?)<\/nav>/s)![1];
  expect([...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(([, href, label]) => [label, href])).toEqual([
    ["Map", "/?lang=en"], ["Live preview", "#live-map"], ["Pricing", "#plans"], ["Request a preview", "#preview"],
  ]);
});

it("keeps the business footer independent of regional navigation", () => {
  const footer = html.match(/<footer>(.*?)<\/footer>/s)![1];
  expect(footer.match(/href="([^"]+)"/g)).toEqual([
    'href="/?lang=en"', 'href="/?lang=en"', 'href="/about"', 'href="/contact"',
    'href="/privacy"', 'href="mailto:support@winegis.com"',
  ]);
  expect(footer).toContain("© 2026 WineGIS");
});

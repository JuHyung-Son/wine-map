import { expect, it } from "vitest";
import { pageHTML, SITEMAP_PATHS } from "../../seo";
import winery from "../../w/demo.html?raw";
import portfolio from "../../p/demo.html?raw";
import { previews } from "./Business";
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

it("keeps the business footer independent of regional navigation", () => {
  const footer = html.match(/<footer>(.*?)<\/footer>/s)![1];
  expect(footer.match(/href="([^"]+)"/g)).toEqual([
    'href="/?lang=en"', 'href="/?lang=en"', 'href="/about"', 'href="/contact"',
    'href="/privacy"', 'href="mailto:support@winegis.com"',
  ]);
  expect(footer).toContain("© 2026 WineGIS");
});

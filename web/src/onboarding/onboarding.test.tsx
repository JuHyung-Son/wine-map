import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import setupPage from "../../business/onboarding.html?raw";
import tenantPage from "../../w/template.html?raw";
import { setLocale } from "../locale";
import { readSite, showsBadge } from "../tenant/site";
import { readAnswer, type Saved } from "./api";
import { embedSnippet, findErrors, parseDomains, slugOf, type Draft } from "./details";
import { onboardingCopy } from "../locales/onboarding";
import { LANGUAGES, type Locale } from "../locale";
import { PageView, type Page } from "./Onboarding";

afterEach(() => setLocale("ko"));

const draft: Draft = { name: "Domaine Valmont", slug: null, region: "burgundy", domains: "", email: "cellar@valmont.example", website: "", notes: "" };
const saved: Saved = { slug: "domaine-valmont", plan: "pro", status: "template", name: "Domaine Valmont", region: "burgundy", domains: [], email: "cellar@valmont.example", website: "", notes: "" };

describe("what the customer types", () => {
  it("suggests an address from the name until the customer writes one", () => {
    expect(slugOf({ ...draft, name: "Château d’Œuf & Fils" })).toBe("chateau-doeuf-fils");
    expect(slugOf({ ...draft, name: "a".repeat(39) + " b" })).toBe("a".repeat(39));
    expect(slugOf({ ...draft, slug: "valmont" })).toBe("valmont");
    expect(slugOf({ ...draft, slug: "" })).toBe("");
  });

  it("reads hostnames from pasted addresses and international names", () => {
    expect(parseDomains("https://www.Valmont.example/visit?a=1, valmont.example:8080\nshop.valmont.example  valmont.example"))
      .toEqual(["www.valmont.example", "valmont.example", "shop.valmont.example"]);
    expect(parseDomains("château.example")).toEqual(["xn--chteau-xta.example"]);
    expect(parseDomains(" , \n")).toEqual([]);
    expect(parseDomains("valmont..com^")).toEqual(["valmont..com^"]);
  });

  it("names the fields to fix before asking the server", () => {
    expect(findErrors(draft)).toEqual({});
    expect(findErrors({ ...draft, name: " ", region: "", email: "" }))
      .toEqual({ name: "required", slug: "required", region: "required", email: "required" });
    for (const slug of ["ab", "Valmont", "a--b", "-abc", "a".repeat(41)]) expect(findErrors({ ...draft, slug }), slug).toEqual({ slug: "invalid" });
  });

  it("escapes the name in the embed code the way the welcome email does", () => {
    expect(embedSnippet("domaine-valmont", `Valmont "A" & <B>'s`)).toBe(
      '<iframe src="https://winegis.com/w/domaine-valmont?embed=1" title="Valmont &#34;A&#34; &amp; &lt;B&gt;&#39;s" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>');
  });
});

describe("answers of the onboarding API", () => {
  const answer = (status: number, body: unknown) => readAnswer(new Response(JSON.stringify(body), { status }));
  it.each([
    [200, { mode: "setup", plan: "pro" }, { at: "setup", plan: "pro" }],
    [201, { slug: "a-b", manage_token: "k", emailed: true }, { at: "created", links: { slug: "a-b", manage_token: "k", emailed: true } }],
    [202, { mode: "pending" }, { at: "pending" }],
    [400, { error: "bad_txn" }, { at: "missing" }],
    [400, { error: "invalid", fields: { email: "invalid" } }, { at: "invalid", fields: { email: "invalid" } }],
    [400, { error: "bad_request" }, { at: "failed" }],
    [404, { error: "not_found" }, { at: "missing" }],
    [409, { error: "exists", slug: "a-b" }, { at: "exists", slug: "a-b" }],
    [409, { error: "invalid", fields: { slug: "taken" } }, { at: "invalid", fields: { slug: "taken" } }],
    [410, { error: "ended" }, { at: "ended" }],
    [500, { error: "unavailable" }, { at: "failed" }],
  ])("reads %i %o", async (status, body, expected) => {
    expect(await answer(status, body)).toEqual(expected);
  });
});

describe("the setup page", () => {
  const render = (page: Page) => renderToStaticMarkup(<PageView page={page} linkKey={page.at === "edit" ? { token: "key" } : { txn: "txn_1" }} show={vi.fn()} retry={vi.fn()} />);
  const done = (emailed: boolean, embeds: boolean): Page =>
    ({ at: "done", links: { slug: "domaine-valmont", manage_token: "secret-key", emailed }, name: "Domaine Valmont", email: "cellar@valmont.example", embeds });

  it.each(Object.keys(LANGUAGES) as Locale[])("shows the three links and says when one must be saved in %s", async lang => {
    await setLocale(lang, false);
    const html = render(done(true, true));
    expect(html).toContain("https://winegis.com/w/domaine-valmont</textarea>");
    expect(html).toContain("&lt;iframe src=&quot;https://winegis.com/w/domaine-valmont?embed=1&quot;");
    expect(html).toContain(`https://winegis.com/business/onboarding?token=secret-key${lang === "en" ? "" : `&amp;lang=${lang}`}</textarea>`);
    expect(html).toContain(`href="/w/domaine-valmont?preview=1${lang === "en" ? "" : `&amp;lang=${lang}`}"`);
    expect(html).toContain("cellar@valmont.example");
    expect(html).toContain(onboardingCopy[lang].done.body);
    expect(html).not.toContain("onboarding-notice");

    const unsent = render(done(false, false));
    expect(unsent).toContain(onboardingCopy[lang].done.notEmailed);
    expect(unsent).toContain(`<a href="/business/onboarding?token=secret-key${lang === "en" ? "" : `&amp;lang=${lang}`}">`);
  });

  it("keeps the address read-only and explains custom maps when editing", async () => {
    await setLocale("en", false);
    const html = render({ at: "edit", saved });
    expect(html.match(/<input[^>]*id="slug"[^>]*>/)![0]).toMatch(/readOnly=""[^>]*value="domaine-valmont"/);
    expect(html).toContain("support@winegis.com");
    expect(html).not.toContain("sent to us as a request");
    expect(render({ at: "edit", saved: { ...saved, status: "custom" } })).toContain("sent to us as a request");
    expect(render({ at: "edit", saved: { ...saved, status: "inactive" } })).toContain("the map is not live");
  });

  it("points a customer who reloads after setup to the emailed link and support", async () => {
    await setLocale("en", false);
    const html = render({ at: "exists", slug: "domaine-valmont" });
    expect(html).toContain("private edit link in your welcome email");
    expect(html).toContain('href="mailto:support@winegis.com"');
  });
});

describe("the customer map page", () => {
  it("shows the badge only in the owner's own window", () => {
    expect(showsBadge("?preview=1", false)).toBe(true);
    expect(showsBadge("?preview=1&lang=ko", false)).toBe(true);
    expect(showsBadge("", false)).toBe(false);
    expect(showsBadge("?preview=1", true)).toBe(false);
    expect(showsBadge("?preview=1&embed=1", false)).toBe(false);
  });

  it("separates an unavailable map from a failed request", async () => {
    const read = (status: number, body: unknown) => readSite(new Response(JSON.stringify(body), { status }));
    expect(await read(200, { slug: "domaine-valmont", name: "Domaine Valmont", region: "napa", status: "template" }))
      .toEqual({ at: "live", name: "Domaine Valmont", region: "napa", status: "template" });
    expect(await read(200, { status: "inactive" })).toEqual({ at: "unavailable" });
    expect(await read(404, { error: "not_found" })).toEqual({ at: "unavailable" });
    expect(await read(500, {})).toEqual({ at: "failed" });
  });
});

it("ships both pages unindexed and without tags or outside requests", () => {
  for (const html of [setupPage, tenantPage]) {
    expect(html).toContain('name="robots" content="noindex, nofollow"');
    expect(html).not.toMatch(/https?:|google-tag|oaiq/);
  }
  expect(setupPage).toContain('name="referrer" content="no-referrer"');
});

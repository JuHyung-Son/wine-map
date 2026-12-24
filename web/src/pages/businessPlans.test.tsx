import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import copies from "./businessCopy.json";
import type { BusinessLang } from "./businessInquiry";
import { PlansView } from "./BusinessPlans";
import { checkoutEmail, loadCheckout, openOnboarding, type CompletedOrder, type Cycle } from "./paddleCheckout";

afterEach(() => vi.unstubAllGlobals());

const config = (environment = "sandbox") => ({
  enabled: true, environment, clientToken: "test_fake",
  prices: {
    standard: { monthly: "pri_sm", yearly: "pri_sy" },
    pro: { monthly: "pri_pm", yearly: "pri_py" },
    importer: { monthly: "pri_im", yearly: "pri_iy" },
  },
});

/** Stubs the network, the script tag and Paddle.js. */
function stubBrowser(response: () => Promise<unknown>, blocked = false) {
  const calls: unknown[][] = [];
  const scripts: string[] = [];
  let emit = (_event: { name?: string; data?: CompletedOrder }) => {};
  const paddle = {
    Environment: { set: (value: string) => calls.push(["environment", value]) },
    Initialize: ({ token, eventCallback }: { token: string; eventCallback: typeof emit }) => {
      calls.push(["initialize", token]);
      emit = eventCallback;
    },
    Checkout: { open: (options: unknown) => calls.push(["open", options]) },
  };
  const win: { Paddle?: typeof paddle } = {};
  vi.stubGlobal("window", win);
  vi.stubGlobal("fetch", vi.fn(response));
  vi.stubGlobal("document", {
    createElement: () => ({}),
    head: { append(script: HTMLScriptElement) {
      scripts.push(script.src);
      if (blocked) return script.onerror?.(new Event("error"));
      win.Paddle = paddle;
      script.onload?.(new Event("load"));
    } },
  });
  return { calls, scripts, emit: (name: string, data?: CompletedOrder) => emit({ name, data }) };
}

const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return text(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

type ButtonProps = { "aria-label"?: string; children?: ReactNode; onClick(): void };
function buttons(node: ReactNode): ReactElement<ButtonProps>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<ButtonProps>(node)) return [];
  return node.type === "button" ? [node] : buttons(node.props.children);
}

/** The plans section with the state the page keeps for it. */
async function plansPage(lang: BusinessLang = "en", signal = new AbortController().signal) {
  let cycle: Cycle = "monthly", completed = false;
  const openCheckout = await loadCheckout(signal, () => { completed = true; });
  const view = () => PlansView({ copy: copies[lang], onChoose: () => {}, cycle, onCycle: next => { cycle = next; }, openCheckout, completed });
  const name = (button: ReactElement<ButtonProps>) => button.props["aria-label"] ?? text(button);
  return {
    html: () => renderToStaticMarkup(view()),
    names: () => buttons(view()).map(name),
    click(label: string) {
      const found = buttons(view()).filter(button => name(button) === label);
      expect(found, label).toHaveLength(1);
      found[0].props.onClick();
    },
  };
}

const allCards = (html: string) => html.match(/<article.*?<\/article>/gs)!;
/** The paid plans; the free card comes first. */
const cards = (html: string) => allCards(html).slice(1);
const priceRows = (card: string) => [...card.match(/<dl class="business-prices">(.*?)<\/dl>/s)![1].matchAll(/<div>(.*?)<\/div>/gs)]
  .map(([, row]) => [...row.matchAll(/<dd[^>]*>(.*?)<\/dd>/gs)].map(([, value]) => value));

it.each([
  ["en", "Monthly", "Annual 2 months free", ["$39 / month", "$79 / month"], ["$390 / year", "$790 / year"],
    ["Save $78 a year", "Save $158 a year"]],
  ["ko", "월간", "연간 2개월 무료", ["$39/월", "$79/월"], ["$390/년", "$790/년"],
    ["연간 $78 절약", "연간 $158 절약"]],
] as const)("leads with the chosen billing cycle and keeps both prices in %s", async (lang, monthly, annual, perMonth, perYear, savings) => {
  stubBrowser(json({ enabled: false }));
  const page = await plansPage(lang);
  const pressed = () => [...page.html().matchAll(/aria-pressed="(\w+)"/g)].map(([, value]) => value);

  expect(pressed()).toEqual(["true", "false"]);
  expect(cards(page.html()).map(priceRows)).toEqual([0, 1].map(i => [[perMonth[i]], [perYear[i]]]));

  page.click(annual);
  expect(pressed()).toEqual(["false", "true"]);
  expect(cards(page.html()).map(priceRows)).toEqual([0, 1].map(i => [[perYear[i], savings[i]], [perMonth[i]]]));

  page.click(monthly);
  expect(cards(page.html()).map(priceRows)).toEqual([0, 1].map(i => [[perMonth[i]], [perYear[i]]]));
});

it.each(["en", "ko"] as const)("keeps the free card at $0 in both cycles and out of the checkout in %s", async lang => {
  stubBrowser(json(config()));
  const page = await plansPage(lang), { billing, free } = copies[lang];
  const before = allCards(page.html())[0];
  expect(priceRows(before)).toEqual([["$0"], [free.noPayment]]);
  expect(before).not.toContain("<button");
  page.click(`${billing.yearly} ${billing.free}`);
  expect(allCards(page.html())[0]).toBe(before);
});

it.each([
  ["checkout is disabled", json({ ...config(), enabled: false })],
  ["the server fails", json(config(), 503)],
  ["the response is not JSON", async () => new Response("<html>")],
  ["the network fails", async () => { throw new TypeError("offline"); }],
])("offers only the preview request and loads no script when %s", async (_, response) => {
  const { scripts } = stubBrowser(response);
  const page = await plansPage();
  expect(scripts).toEqual([]);
  expect(page.names()).toEqual(["Monthly", "Annual 2 months free"]);
  for (const card of cards(page.html())) expect(card).toContain('<a class="btn primary" href="#preview">Request a free preview</a>');
});

it("falls back to the preview request when Paddle.js is blocked", async () => {
  const { scripts, calls } = stubBrowser(json(config()), true);
  const page = await plansPage();
  expect(scripts).toEqual(["https://cdn.paddle.com/paddle/v2/paddle.js"]);
  expect(calls).toEqual([]);
  expect(page.names()).toEqual(["Monthly", "Annual 2 months free"]);
});

it("does not load Paddle.js for a page that is already gone", async () => {
  const controller = new AbortController();
  const { scripts } = stubBrowser(async () => {
    controller.abort();
    return new Response(JSON.stringify(config()));
  });
  await plansPage("en", controller.signal);
  expect(scripts).toEqual([]);
});

it.each([
  ["en", "Annual 2 months free", "Subscribe", "Request a free preview"],
  ["ko", "연간 2개월 무료", "구독 시작하기", "무료 프리뷰 신청하기"],
  ["fr", "Annuel 2 mois offerts", "S’abonner", "Demander un aperçu gratuit"],
  ["it", "Annuale 2 mesi gratis", "Abbonati", "Richiedi un’anteprima gratuita"],
  ["es", "Anual 2 meses gratis", "Suscribirse", "Solicitar una vista previa gratis"],
  ["ja", "年払い 2か月無料", "購読を始める", "無料プレビューを申し込む"],
] as const)("opens the checkout for the plan and cycle on the card in %s", async (lang, annual, subscribe, preview) => {
  const { calls } = stubBrowser(json(config()));
  const page = await plansPage(lang);
  for (const card of cards(page.html())) {
    expect(card).toContain(`>${subscribe}</button>`);
    expect(card).toContain(`<a href="#preview">${preview}</a>`);
  }
  calls.length = 0;
  const plans = ["Winery Standard", "Winery Pro"];
  for (const plan of plans) page.click(`${subscribe}: ${plan}`);
  page.click(annual);
  for (const plan of plans) page.click(`${subscribe}: ${plan}`);
  expect(calls).toEqual(["pri_sm", "pri_pm", "pri_sy", "pri_py"].map(priceId => ["open", {
    items: [{ priceId, quantity: 1 }],
    settings: { displayMode: "overlay", theme: "light", locale: lang },
  }]));
});

it("selects the sandbox before initializing and leaves production alone", async () => {
  const sandbox = stubBrowser(json(config("sandbox")));
  await plansPage();
  expect(sandbox.calls).toEqual([["environment", "sandbox"], ["initialize", "test_fake"]]);
  const production = stubBrowser(json(config("production")));
  await plansPage();
  expect(production.calls).toEqual([["initialize", "test_fake"]]);
});

it.each([
  ["en", "Thank you, your order is in"],
  ["ko", "감사합니다. 주문이 접수되었습니다"],
] as const)("confirms a completed checkout in %s", async (lang, title) => {
  const { emit } = stubBrowser(json(config()));
  const page = await plansPage(lang);
  emit("checkout.loaded");
  expect(page.html()).toContain('<div role="status"></div>');
  emit("checkout.completed");
  const banner = page.html().match(/<div role="status">(.*?)<\/div><\/div>/s)![1];
  expect(banner).toContain(title);
  expect(banner).toContain('<a href="mailto:support@winegis.com">support@winegis.com</a>');
});

it.each([
  ["en", "/business/onboarding?txn=txn_01valmont"],
  ["fr", "/business/onboarding?txn=txn_01valmont&lang=fr"],
  ["ko", "/business/onboarding?txn=txn_01valmont&lang=ko"],
] as const)("opens the setup page after payment and keeps the email out of the address in %s", async (lang, href) => {
  const { emit } = stubBrowser(json(config()));
  const assign = vi.fn();
  Object.assign(window, { location: { assign } });
  const stored = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) });
  const opened: boolean[] = [];
  await loadCheckout(new AbortController().signal, order => opened.push(openOnboarding(order, lang)));

  emit("checkout.completed", { transaction_id: "txn_01valmont", customer: { email: "cellar@valmont.example" } });
  expect(assign.mock.lastCall).toEqual([href]);
  expect(checkoutEmail()).toBe("cellar@valmont.example");

  emit("checkout.completed", { transaction_id: "txn_01valmont", customer: null });
  expect(checkoutEmail()).toBe("");

  emit("checkout.completed", {});
  expect(opened).toEqual([true, true, false]);
  expect(assign).toHaveBeenCalledTimes(2);
});

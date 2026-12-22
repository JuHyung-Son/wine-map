import type { BusinessLang } from "./businessInquiry";

export type Plan = "standard" | "pro" | "importer";
export type Cycle = "monthly" | "yearly";
export type OpenCheckout = (plan: Plan, cycle: Cycle, locale: BusinessLang) => void;

/** GET /api/billing/config */
type BillingConfig = {
  enabled: boolean;
  environment: "sandbox" | "production";
  clientToken: string;
  prices: Record<Plan, Record<Cycle, string>>;
};

/** The part of a checkout.completed event used here. */
export type CompletedOrder = { transaction_id?: string; customer?: { email?: string } | null };

/** The part of Paddle.js v2 used here. */
type PaddleJs = {
  Environment: { set(environment: "sandbox"): void };
  Initialize(options: { token: string; eventCallback(event: { name?: string; data?: CompletedOrder }): void }): void;
  Checkout: {
    open(options: {
      items: { priceId: string; quantity: number }[];
      settings: { displayMode: "overlay"; theme: "light"; locale: BusinessLang };
    }): void;
  };
};

declare global {
  interface Window { Paddle?: PaddleJs }
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.append(script);
  });
}

const EMAIL_KEY = "winegis.checkout.email";

/** The email used at checkout, kept for this tab only so it never appears in a URL. */
export function checkoutEmail(): string {
  try { return sessionStorage.getItem(EMAIL_KEY) ?? ""; } catch { return ""; }
}

/** Opens the setup page for a paid order. False when Paddle sent no transaction id. */
export function openOnboarding(order: CompletedOrder | undefined, lang: BusinessLang): boolean {
  if (!order?.transaction_id) return false;
  try { sessionStorage.setItem(EMAIL_KEY, order.customer?.email ?? ""); } catch { /* the customer types it */ }
  window.location.assign("/business/onboarding?" + new URLSearchParams({ txn: order.transaction_id, ...(lang === "ko" && { lang }) }));
  return true;
}

/**
 * Resolves to a function that opens the checkout, or to undefined when it is
 * not configured, blocked or aborted. Paddle.js loads only when it is configured.
 */
export async function loadCheckout(signal: AbortSignal, onCompleted: (order?: CompletedOrder) => void): Promise<OpenCheckout | undefined> {
  try {
    const response = await fetch("/api/billing/config", { signal });
    if (!response.ok) return;
    const config: BillingConfig = await response.json();
    if (config.enabled !== true || signal.aborted) return;
    await loadScript("https://cdn.paddle.com/paddle/v2/paddle.js");
    const paddle = window.Paddle;
    if (!paddle || signal.aborted) return;
    if (config.environment === "sandbox") paddle.Environment.set("sandbox");
    paddle.Initialize({
      token: config.clientToken,
      eventCallback: event => {
        if (event.name === "checkout.completed") onCompleted(event.data);
      },
    });
    return (plan, cycle, locale) => paddle.Checkout.open({
      items: [{ priceId: config.prices[plan][cycle], quantity: 1 }],
      settings: { displayMode: "overlay", theme: "light", locale },
    });
  } catch {
    return; // the page keeps its preview request
  }
}

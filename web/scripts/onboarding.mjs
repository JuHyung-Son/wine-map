// CHROME=... PADDLE_WEBHOOK_SECRET=... node web/scripts/onboarding.mjs http://127.0.0.1:8097 [screenshot dir]
// A paid order becomes a live customer map, is edited through the private link and ends with the subscription.
// It creates customer records and spools mail, so run it only against a server started with throwaway
// PADDLE_DATA_DIR and -contact-dir directories and the same PADDLE_WEBHOOK_SECRET.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import featureMap from "../../docs/feature-map.json" with { type: "json" };
import { launch } from "./browser.mjs";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8097").origin;
assert.equal(new URL(base).hostname, "127.0.0.1");
const shots = process.argv[3] ?? ".tmp/shots/onboarding";
const secret = process.env.PADDLE_WEBHOOK_SECRET;
assert.ok(secret, "set PADDLE_WEBHOOK_SECRET to the value the server uses");
mkdirSync(shots, { recursive: true });

const day = 86_400_000;
const iso = offset => new Date(Date.now() + offset).toISOString();
let events = 0;

async function webhook(run, type, data) {
  const body = JSON.stringify({ event_id: `evt_${run}${++events}`, event_type: type, occurred_at: iso(0), data });
  const ts = Math.floor(Date.now() / 1000);
  const h1 = createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex");
  const response = await fetch(base + "/api/paddle/webhook", {
    method: "POST", body, headers: { "Content-Type": "application/json", "Paddle-Signature": `ts=${ts};h1=${h1}` },
  });
  assert.equal(response.status, 200, `${type}: ${await response.text()}`);
}

const items = [{ price: { id: process.env.PADDLE_PRICE_PRO_MONTHLY ?? "pri_pro", product_id: "pro_map" } }];
const subscription = (run, extra) => ({
  id: `sub_${run}`, status: "active", customer_id: `ctm_${run}`, items, billing_cycle: { interval: "month", frequency: 1 },
  next_billed_at: iso(30 * day), current_billing_period: { starts_at: iso(-day), ends_at: iso(30 * day) }, scheduled_change: null, ...extra,
});

async function noSidewaysScroll(page) {
  const [content, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(content <= width, `content is ${content}px wide in a ${width}px window`);
}

/** Waits for a settled 3D map that frames the region. */
async function expectMap(target, region) {
  const { box } = featureMap.regions.find(({ id }) => id === region);
  await target.waitForFunction(() => {
    const map = window.__map;
    return map?.isStyleLoaded() && !map.isMoving() && map.getTerrain() && map.getPitch() > 40;
  }, null, { timeout: 60_000 });
  const { center, zoom, fit } = await target.evaluate(([w, s, e, n]) => {
    const map = window.__map;
    return { center: map.getCenter().toArray(), zoom: map.getZoom(), fit: map.cameraForBounds([[w, s], [e, n]], { padding: 80 }).zoom };
  }, box);
  assert.ok(center[0] > box[0] && center[0] < box[2] && center[1] > box[1] && center[1] < box[3], `${region}: centre ${center}`);
  assert.ok(Math.abs(zoom - fit) < 1.5, `${region}: zoom ${zoom} does not frame the region (${fit})`);
}

const browser = await launch();
try {
  for (const { width, lang } of [{ width: 1440, lang: "en" }, { width: 390, lang: "ko" }]) {
    const run = Date.now().toString(36) + width;
    const slug = `domaine-valmont-${run}`;
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    // As if checkout had just stored the buyer's email in this tab.
    await context.addInitScript(() => sessionStorage.setItem("winegis.checkout.email", "cellar@valmont.example"));
    const errors = [], hosts = new Set();
    context.on("page", page => {
      // The init scripts of the checks throw in the blank page every tab starts with.
      page.on("pageerror", error => { if (page.url() !== "about:blank") errors.push(error.message); });
      page.on("request", request => {
        const { protocol, hostname } = new URL(request.url());
        if (protocol.startsWith("http")) hosts.add(hostname);
      });
    });
    const shot = (page, name) => page.screenshot({ path: `${shots}/${width}-${name}.png`, fullPage: true });
    const query = lang === "ko" ? "&lang=ko" : "";

    // The customer arrives before the webhook does; the form opens by itself.
    const page = await context.newPage();
    const loaded = await page.goto(`${base}/business/onboarding?txn=txn_${run}${query}`);
    const headers = loaded.headers();
    assert.equal(headers["cache-control"], "no-store");
    assert.equal(headers["referrer-policy"], "no-referrer");
    await page.locator("h1").waitFor();
    assert.equal(await page.locator("form").count(), 0, "no form before the payment is confirmed");
    await shot(page, "1-pending");
    await webhook(run, "subscription.activated", subscription(run));
    await webhook(run, "transaction.completed", {
      id: `txn_${run}`, status: "completed", customer_id: `ctm_${run}`, subscription_id: `sub_${run}`, items,
      currency_code: "USD", details: { totals: { grand_total: "7900" } }, billed_at: iso(0),
    });
    await page.locator("form").waitFor();
    assert.equal(await page.locator("#email").inputValue(), "cellar@valmont.example");

    await page.locator("form button").click();
    assert.equal(await page.evaluate(() => document.activeElement.id), "name", "the first mistake takes focus");
    assert.equal(await page.locator(".onboarding-field .onboarding-error").count(), 3);
    await noSidewaysScroll(page);
    await shot(page, "2-errors");

    await page.fill("#name", "Domaine Valmont");
    assert.equal(await page.locator("#slug").inputValue(), "domaine-valmont");
    await page.fill("#slug", "demo");
    await page.selectOption("#region", "burgundy");
    await page.fill("#notes", "Seven parcels");
    await page.locator("form button").click();
    await page.locator("#slug-error").waitFor();
    assert.equal(await page.locator("#notes").inputValue(), "Seven parcels", "answers survive a refusal");
    await page.fill("#slug", slug);
    assert.equal(await page.locator("#slug-error").count(), 0, "editing clears the mistake");
    await shot(page, "3-form");
    await page.locator("form button").click();

    await page.locator("#edit").waitFor();
    assert.equal(await page.locator("#live").inputValue(), `https://winegis.com/w/${slug}`);
    assert.equal(await page.locator("#embed").inputValue(),
      `<iframe src="https://winegis.com/w/${slug}?embed=1" title="Domaine Valmont" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`);
    const editLink = new URL(await page.locator("#edit").inputValue());
    assert.equal(editLink.origin + editLink.pathname, "https://winegis.com/business/onboarding");
    assert.equal(await page.locator(".onboarding-notice").count(), 1, "embedding needs a domain");
    await noSidewaysScroll(page);
    await shot(page, "4-done");
    const again = await page.evaluate(async txn => {
      const response = await fetch(`/api/onboarding?txn=${txn}`);
      return [response.status, await response.json()];
    }, `txn_${run}`);
    assert.deepEqual(again, [409, { error: "exists", slug }]);
    await page.reload();
    await page.locator(`a[href="/w/${slug}"]`).waitFor();
    await shot(page, "5-reload");
    assert.deepEqual([...hosts], ["127.0.0.1"], "the setup page makes no outside request");

    // A visitor, the owner's preview, and an embed.
    const visitor = await context.newPage();
    await visitor.goto(`${base}/w/${slug}?debug`);
    await visitor.locator("h1", { hasText: "Domaine Valmont" }).waitFor();
    await expectMap(visitor, "burgundy");
    assert.equal(await visitor.locator(".tenant-badge").count(), 0);
    await noSidewaysScroll(visitor);
    await shot(visitor, "6-visitor");

    await visitor.goto(`${base}/w/${slug}?preview=1&debug${query}`);
    await visitor.locator(".tenant-badge").waitFor();
    await expectMap(visitor, "burgundy");
    assert.equal(new URL(visitor.url()).searchParams.get("preview"), "1", "the map keeps preview in the URL");
    await shot(visitor, "7-preview");

    await visitor.goto(`${base}/business/onboarding`);
    await visitor.evaluate(src => {
      document.body.innerHTML = `<iframe src="${src}" style="width:100%;height:640px;border:0"></iframe>`;
    }, `/w/${slug}?preview=1&debug`);
    const frame = await (await visitor.locator("iframe").elementHandle()).contentFrame();
    await frame.locator("h1", { hasText: "Domaine Valmont" }).waitFor();
    await expectMap(frame, "burgundy");
    assert.equal(await frame.locator(".tenant-badge").count(), 0, "no badge in an embed");
    await shot(visitor, "8-embed");
    assert.deepEqual([...hosts].filter(host => /google-analytics|googletagmanager|doubleclick|openai/.test(host)), []);

    // The private link changes the live page and who may embed it.
    await page.goto(base + editLink.pathname + editLink.search);
    await page.locator("form").waitFor();
    assert.equal(await page.locator("#slug").getAttribute("readonly"), "");
    assert.equal(await page.locator("#notes").inputValue(), "Seven parcels");
    await page.fill("#name", "Domaine Valmont & Fils");
    await page.selectOption("#region", "napa");
    await page.fill("#domains", "https://www.valmont.example/visit, valmont.example");
    const [saved] = await Promise.all([
      page.waitForResponse(response => response.request().method() === "PUT"),
      page.locator("form button").click(),
    ]);
    assert.equal(saved.status(), 200);
    await page.waitForFunction(() => document.querySelector("#embed").value.includes("Valmont &amp; Fils"));
    await noSidewaysScroll(page);
    await shot(page, "9-edited");
    const live = await visitor.goto(`${base}/w/${slug}?debug&lang=ja`);
    assert.match(live.headers()["content-security-policy"], /frame-ancestors 'self' https:\/\/www\.valmont\.example https:\/\/valmont\.example/);
    await visitor.locator("h1", { hasText: "Domaine Valmont & Fils" }).waitFor();
    await expectMap(visitor, "napa");
    await shot(visitor, "10-after-edit");

    // The paid period is over.
    await webhook(run, "subscription.canceled", subscription(run, {
      status: "canceled", next_billed_at: null, current_billing_period: { starts_at: iso(-31 * day), ends_at: iso(-1000) },
    }));
    const mapRequests = [];
    visitor.on("request", request => { if (/\/(tiles|ign)\/|\/api\/(?!onboarding)/.test(request.url())) mapRequests.push(request.url()); });
    await visitor.goto(`${base}/w/${slug}?preview=1`);
    await visitor.locator(".tenant-message h1").waitFor();
    assert.equal(await visitor.locator(".app, .tenant-badge").count(), 0);
    assert.doesNotMatch(await visitor.locator("body").innerText(), /Valmont/);
    await visitor.waitForLoadState("networkidle");
    assert.deepEqual(mapRequests, [], "an unavailable page loads no map");
    await shot(visitor, "11-ended");

    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log(`PASS onboarding from payment to cancellation. Screenshots in ${shots}`);
} finally {
  await browser.close();
}

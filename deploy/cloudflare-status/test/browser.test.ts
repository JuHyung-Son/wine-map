import { afterEach, describe, expect, it, vi } from "vitest";
import { BROWSER_HOSTS, browserScript, MEASUREMENTS } from "../src/browser";
import { TEXT } from "../src/text";

const t = TEXT.en;

/** Runs the page's script against a minimal document. */
function load(fetcher: (url: string, init: RequestInit) => Promise<Response>) {
  const cells = Object.fromEntries(MEASUREMENTS.map((m) => [`browser-${m.id}`, { textContent: "–", className: "" }]));
  let click = () => {};
  let disabled = false;
  const button = {
    addEventListener: (_: string, run: () => void) => { click = run; },
    setAttribute: () => { disabled = true; },
    removeAttribute: () => { disabled = false; },
  };
  const document = { getElementById: (id: string) => id === "browser" ? { querySelector: () => button } : cells[id] };
  const fetch = vi.fn(fetcher);
  new Function("document", "fetch", browserScript(t))(document, fetch);
  return { fetch, click: () => click(), busy: () => disabled, shown: () => Object.values(cells).map((c) => c.textContent) };
}

afterEach(() => vi.useRealTimers());

describe("measuring in the visitor's browser", () => {
  it("asks only allowed hosts: the home page once, and six different tiles of each kind", () => {
    expect(MEASUREMENTS.map((m) => new Set(m.urls).size)).toEqual([1, 6, 6]);
    for (const url of MEASUREMENTS.flatMap((m) => [...m.urls])) expect(BROWSER_HOSTS).toContain(new URL(url).origin);
  });

  it("measures on load and again on request, past the browser cache, ignoring clicks while it runs", async () => {
    const page = load(async () => new Response("tile"));
    expect(page.shown()).toEqual(Array(3).fill(t.browser.measuring));
    expect(page.busy()).toBe(true);
    page.click();
    await vi.waitFor(() => expect(page.busy()).toBe(false));
    expect(page.shown()).toEqual(Array(3).fill(expect.stringMatching(/^\d+ ms$/)));
    expect(page.fetch).toHaveBeenCalledTimes(13);
    expect(page.fetch.mock.calls[0]).toEqual(["https://winegis.com/", expect.objectContaining({ mode: "no-cors", cache: "no-store" })]);
    page.click();
    await vi.waitFor(() => expect(page.busy()).toBe(false));
    expect(page.fetch).toHaveBeenCalledTimes(26);
  });

  it("shows a failure instead of a time when one tile fails, and still measures the rest", async () => {
    const bad = MEASUREMENTS[1].urls[3];
    const page = load(async (url) => new Response("tile", { status: url === bad ? 404 : 200 }));
    await vi.waitFor(() => expect(page.busy()).toBe(false));
    expect(page.shown()).toEqual([expect.stringMatching(/ ms$/), t.browser.failed, expect.stringMatching(/ ms$/)]);
  });

  it("gives up after ten seconds without an answer", async () => {
    vi.useFakeTimers();
    const page = load((url, init) => url === "https://winegis.com/"
      ? new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))))
      : Promise.resolve(new Response("tile")));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(page.shown()[0]).toBe(t.browser.measuring);
    await vi.advanceTimersByTimeAsync(1);
    expect(page.shown()[0]).toBe(t.browser.timedOut);
  });
});

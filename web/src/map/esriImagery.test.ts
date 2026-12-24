import { afterEach, expect, it, vi } from "vitest";
import placeholderUrl from "./esriPlaceholder.fixture.jpg?inline";
import { loadEsriTile } from "./esriImagery";

const TILE = "server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/157057/80725";
/** The JPEG Esri really sends for that tile. */
const PLACEHOLDER = Uint8Array.from(atob(placeholderUrl.split(",")[1]), c => c.charCodeAt(0));

afterEach(() => vi.unstubAllGlobals());

function load(answer: () => Response, abort = new AbortController()) {
  const request = vi.fn(async (_url: string, init: RequestInit) => { init.signal!.throwIfAborted(); return answer(); });
  vi.stubGlobal("fetch", request);
  return { request, tile: loadEsriTile({ url: `esri-imagery://${TILE}` }, abort) };
}

it("passes an existing tile through unchanged, without hashing it", async () => {
  const digest = vi.spyOn(crypto.subtle, "digest"), body = new Uint8Array([1, 2, 3]);
  const { request, tile } = load(() => new Response(body, { headers: { "Cache-Control": "max-age=86400" } }));
  expect(new Uint8Array((await tile).data)).toEqual(body);
  expect((await tile).cacheControl).toBe("max-age=86400");
  expect(request.mock.calls.map(([url]) => url)).toEqual([`https://${TILE}`]);
  expect(digest).not.toHaveBeenCalled();
  digest.mockRestore();
});

it("reports the placeholder sent with status 200 as a missing tile", async () => {
  const { request, tile } = load(() => new Response(PLACEHOLDER));
  await expect(tile).rejects.toMatchObject({ status: 404 });
  expect(request).toHaveBeenCalledOnce();
});

it("keeps a real tile that happens to have the placeholder's size", async () => {
  const body = PLACEHOLDER.slice();
  body[body.length - 1] ^= 1;
  expect(new Uint8Array((await load(() => new Response(body)).tile).data)).toEqual(body);
});

it("does not take a network or server failure, or an aborted request, for missing imagery", async () => {
  await expect(load(() => { throw new TypeError("Failed to fetch"); }).tile).rejects.toThrow(TypeError);
  await expect(load(() => new Response("", { status: 503 })).tile).rejects.toMatchObject({ status: 503 });
  const abort = new AbortController();
  abort.abort();
  await expect(load(() => new Response(), abort).tile).rejects.toMatchObject({ name: "AbortError" });
});

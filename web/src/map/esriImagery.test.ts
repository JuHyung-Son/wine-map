import { afterEach, beforeEach, expect, it, vi } from "vitest";
import placeholderUrl from "./esriPlaceholder.fixture.jpg?inline";

const BASE = "server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const TILE = new Uint8Array([1, 2, 3]).buffer;
const CROPPED = new Uint8Array([9]).buffer;
/** The JPEG Esri really sends, from tile 18/157057/80725. */
const PLACEHOLDER = Uint8Array.from(atob(placeholderUrl.split(",")[1]), c => c.charCodeAt(0));
const found = () => new Response(TILE, { headers: { "Cache-Control": "max-age=86400" } });
const placeholder = () => new Response(PLACEHOLDER);
const missing = () => new Response("", { status: 404 });

const drawImage = vi.fn();
let requests: string[];
let load: (path: string, abort?: AbortController) => Promise<{ data: ArrayBuffer; cacheControl: string | null }>;

/** Answers by "z/y/x", and records every request. */
function esri(answer: (path: string) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    expect(url.startsWith(`https://${BASE}/`)).toBe(true);
    const path = url.slice(`https://${BASE}/`.length);
    requests.push(path);
    return answer(path);
  }));
}

beforeEach(async () => {
  requests = [];
  drawImage.mockClear();
  vi.stubGlobal("createImageBitmap", async () => ({ close() {} }));
  vi.stubGlobal("OffscreenCanvas", class {
    getContext = () => ({ drawImage });
    convertToBlob = async () => new Blob([CROPPED]);
  });
  vi.resetModules(); // a new parent cache
  const { loadEsriTile } = await import("./esriImagery");
  load = (path, abort = new AbortController()) => loadEsriTile({ url: `esri-imagery://${BASE}/${path}` }, abort);
});
afterEach(() => vi.unstubAllGlobals());

/** Source rectangle [x, y, width, height] of each crop. */
const crops = () => drawImage.mock.calls.map(call => {
  expect(call.slice(5)).toEqual([0, 0, 256, 256]);
  return call.slice(1, 5);
});

it("passes an existing tile through unchanged", async () => {
  esri(found);
  const tile = await load("17/78528/40362");
  expect(new Uint8Array(tile.data)).toEqual(new Uint8Array(TILE));
  expect(tile.cacheControl).toBe("max-age=86400");
  expect(requests).toEqual(["17/78528/40362"]);
  expect(drawImage).not.toHaveBeenCalled();
});

it.each([
  ["18/157056/80724", [0, 0]], ["18/157056/80725", [128, 0]],
  ["18/157057/80724", [0, 128]], ["18/157057/80725", [128, 128]],
])("cuts %s out of its parent (row before column)", async (path, [x, y]) => {
  esri(p => p.startsWith("17/78528/40362") ? found() : missing());
  expect(new Uint8Array((await load(path)).data)).toEqual(new Uint8Array(CROPPED));
  expect(crops()).toEqual([[x, y, 128, 128]]);
});

it("goes two levels up when the parent is missing too", async () => {
  esri(p => p.startsWith("16/39264/20181") ? found() : missing());
  await load("18/157057/80727"); // 157057 & 3 = 1, 80727 & 3 = 3
  expect(crops()).toEqual([[192, 64, 64, 64]]);
  expect(requests).toEqual(["18/157057/80727", "17/78528/40363", "16/39264/20181"]);
});

it("recognises the placeholder sent with status 200", async () => {
  esri(p => p === "17/78528/40362" ? found() : placeholder());
  await load("18/157057/80725");
  expect(crops()).toEqual([[128, 128, 128, 128]]);
  expect(requests).toEqual(["18/157057/80725", "17/78528/40362"]);
});

it("goes two levels up past placeholders", async () => {
  esri(p => p === "16/39264/20181" ? found() : placeholder());
  await load("18/157057/80727");
  expect(crops()).toEqual([[192, 64, 64, 64]]);
});

it("keeps a real tile that happens to have the placeholder's size", async () => {
  const body = PLACEHOLDER.slice();
  body[body.length - 1] ^= 1;
  esri(() => new Response(body));
  expect(new Uint8Array((await load("18/157057/80725")).data)).toEqual(body);
  expect(requests).toEqual(["18/157057/80725"]);
  expect(drawImage).not.toHaveBeenCalled();
});

it("hashes only tiles of the placeholder's size", async () => {
  const digest = vi.spyOn(crypto.subtle, "digest");
  esri(found);
  await load("18/157057/80725");
  expect(digest).not.toHaveBeenCalled();
  esri(p => p.startsWith("18/") ? placeholder() : found());
  await load("18/157057/80725");
  expect(digest).toHaveBeenCalledTimes(1);
  digest.mockRestore();
});

it("reports a 404 to MapLibre when no level has imagery", async () => {
  esri(placeholder);
  await expect(load("18/157057/80725")).rejects.toMatchObject({ status: 404 });
  expect(requests.some(r => r.startsWith("15/"))).toBe(false);
});

it("does not take a network or server failure for missing imagery", async () => {
  esri(() => { throw new TypeError("Failed to fetch"); });
  await expect(load("18/157057/80725")).rejects.toThrow(TypeError);
  esri(() => new Response("", { status: 503 }));
  await expect(load("18/157057/80725")).rejects.toMatchObject({ status: 503 });
  expect(requests.every(r => r.startsWith("18/"))).toBe(true);
});

it("fetches a shared parent once, during and after the request", async () => {
  esri(p => p.startsWith("17/") ? found() : missing());
  await Promise.all(["18/157056/80724", "18/157056/80725", "18/157057/80724"].map(p => load(p)));
  await load("18/157057/80725");
  expect(requests.filter(r => r.startsWith("17/"))).toHaveLength(1);
  expect(crops()).toHaveLength(4);
});

it("does not remember a failed parent request", async () => {
  let down = true;
  esri(p => p.startsWith("18/") ? missing() : new Response(TILE, { status: down ? 503 : 200 }));
  await expect(load("18/157057/80725")).rejects.toMatchObject({ status: 503 });
  down = false;
  await load("18/157057/80725");
  expect(crops()).toHaveLength(1);
});

it("keeps the shared parent for other tiles when one child is aborted", async () => {
  let answer!: (r: Response) => void;
  esri(p => p.startsWith("18/") ? missing() : new Promise<Response>(resolve => { answer = resolve; }));
  const abort = new AbortController();
  const first = load("18/157056/80724", abort), second = load("18/157057/80725");
  await vi.waitFor(() => expect(answer).toBeDefined());
  abort.abort();
  answer(found());
  await expect(first).rejects.toMatchObject({ name: "AbortError" });
  await second;
  expect(crops()).toEqual([[128, 128, 128, 128]]);
});

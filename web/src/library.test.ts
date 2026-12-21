import { describe, expect, it } from "vitest";
import { readLibrary, readShare, shareURL, toggleSaved, visit, type LibraryItem } from "./library";
const item: LibraryItem = { kind: "wine", id: "a/b", name: "Wine A" };
describe("personal library and sharing", () => {
  it("recognizes Rhône links", () => {
    expect(readShare("?kind=rh&id=hermitage")?.item).toEqual({ kind: "rh", id: "hermitage" });
  });
  it("ignores malformed storage and removes duplicate items", () => {
    expect(readLibrary("broken")).toEqual({ saved: [], recent: [] });
    expect(readLibrary("null")).toEqual({ saved: [], recent: [] });
    expect(readLibrary(JSON.stringify({ saved: [null, {}, item, item] })).saved).toEqual([item]);
  });
  it("toggles favorites independently from viewing history", () => {
    expect(toggleSaved([], item)).toEqual([item]);
    expect(toggleSaved([item], item)).toEqual([]);
    expect(toggleSaved([item], { ...item, kind: "producer" })).toHaveLength(2);
  });
  it("keeps 30 unique recent items, newest first", () => {
    let items: LibraryItem[] = [];
    for (let i = 0; i < 35; i++) items = visit(items, { ...item, id: String(i) });
    expect(items).toHaveLength(30);
    expect(items[0].id).toBe("34");
    items = visit(items, { ...item, id: "20" });
    expect(items).toHaveLength(30);
    expect(items[0].id).toBe("20");
  });
  it("round-trips target and camera without copying private or debug parameters", () => {
    const camera = { center: [4.8, 47.2] as [number, number], zoom: 13, bearing: 25, pitch: 50 };
    const url = new URL(shareURL("https://winegis.com/?debug&private=secret", item, "en", camera, true));
    expect(url.searchParams.get("lang")).toBe("en");
    expect(url.searchParams.has("debug")).toBe(false);
    expect(url.searchParams.has("private")).toBe(false);
    expect(readShare(url.search)).toEqual({ item: { kind: item.kind, id: item.id }, camera, terrain: true });
  });
  it("round-trips a named vineyard link", () => {
    const vineyard: LibraryItem={kind:"vineyard",id:"named-ribera-montecastro",name:"Viñedos de Montecastro"};
    const url=new URL(shareURL("https://winegis.com",vineyard,"ko"));
    expect(readShare(url.search)?.item).toEqual({kind:"vineyard",id:vineyard.id});
    expect(readLibrary(JSON.stringify({saved:[vineyard]})).saved).toEqual([vineyard]);
  });
  it("rejects invalid targets and unsafe cameras", () => {
    expect(readShare("?kind=unknown&id=a")).toBeNull();
    expect(readShare("?kind=wine")).toBeNull();
    for (const v of ["1,2,NaN,0,0", "1,2,13,0,90", "1,2,,0,0", "999,2,13,0,0"])
      expect(readShare("?kind=wine&id=a&view=" + v)?.camera).toBeUndefined();
  });
});

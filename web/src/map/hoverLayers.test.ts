import { expect, it, vi } from "vitest";
import { bindHoverLayers } from "./hoverLayers";
import type { MapHit } from "./pickHit";
import { idsFilter } from "./style";

const layers = ["ava-hover", "france-hover-fill", "france-hover-line", "italy-units-geography-hover", "piemonte-mga-geography-hover"];
const unit = (id: string, layer: string): MapHit => ({ kind: "origin-unit", id, name: id, layer });

function bind() {
  const setFilter = vi.fn();
  const show = bindHoverLayers({ getLayer: (id: string) => layers.includes(id) || undefined, setFilter } as never);
  /** Layers changed by one hover, with the ids they now show. */
  return (hit: MapHit | null) => {
    setFilter.mockClear();
    show(hit);
    return Object.fromEntries(setFilter.mock.calls.map(([layer, filter]) => [layer, filter]));
  };
}

it("leaves the map alone while the pointer stays on the same target or on none", () => {
  const hover = bind();
  expect(hover(null)).toEqual({});
  hover({ kind: "ava", id: "oakville", name: "Oakville" });
  expect(hover({ kind: "ava", id: "oakville", name: "Oakville" })).toEqual({});
});

it("changes only the layer of the unit that was entered and the one that was left", () => {
  const hover = bind();
  expect(hover(unit("cannubi", "piemonte-mga-geography-label"))).toEqual({ "piemonte-mga-geography-hover": idsFilter(["cannubi"]) });
  expect(hover(unit("brunate", "piemonte-mga-geography-fill"))).toEqual({ "piemonte-mga-geography-hover": idsFilter(["brunate"]) });
  expect(hover(unit("panzano", "italy-units-geography-fill"))).toEqual({
    "piemonte-mga-geography-hover": idsFilter([]), "italy-units-geography-hover": idsFilter(["panzano"]),
  });
});

it("clears the highlight for other targets, and lights the same one again afterwards", () => {
  const hover = bind(), chablis: MapHit = { kind: "fr", id: "chablis", name: "Chablis" };
  const lit = { "france-hover-fill": idsFilter(["chablis"]), "france-hover-line": idsFilter(["chablis"]) };
  expect(hover(chablis)).toEqual(lit);
  expect(hover({ kind: "climat", id: "chambertin", name: "Chambertin" })).toEqual({ "france-hover-fill": idsFilter([]), "france-hover-line": idsFilter([]) });
  expect(hover(chablis)).toEqual(lit);
});

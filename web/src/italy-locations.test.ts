import { afterEach, expect, it } from "vitest";
import { setLocale, translate } from "./locale";
import { vineyardLayers } from "./map/style";
import report from "../../docs/italy-round4-import-report.json";

afterEach(() => setLocale("ko"));
it("keeps source-registered boundaries dashed rather than surveyed", () => {
 const line = vineyardLayers(true, [], "satellite").find(l => l.id === "vineyard-line");
 expect(line?.type).toBe("line");
 if (line?.type !== "line") throw new Error("missing vineyard boundary");
 expect(line.paint?.["line-dasharray"]).toEqual(["case", ["==", ["get", "location_method"], "map-registration"], ["literal", [3, 2]], ["literal", [1, 0]]]);
});
it("translates all added source limitations, including Colli Senesi", () => {
 setLocale("en");
 for (const v of report.vineyards) expect(translate(v.note)).not.toMatch(/[가-힣]/);
 expect(translate("지리보정 참고 범위:")).toBe("Indicative map-registration range:");
});

import type { Feature, Point } from "geojson";
import { translate } from "../locale";
import { REGION_LIST } from "../regions";

export function overviewPoints(): Feature<Point>[] {
  const points: Feature<Point>[] = [];
  for (const r of REGION_LIST) {
    if (r.france) continue; // Separate france-overview source.
    const regional = !!r.boundary || r.appellationKind === "ava";
    const [w,s,e,n] = r.box;
    // Use the navigation box only as a label anchor, never as a boundary.
    const labels = r.overviewLabels ?? (regional ? [{id:"overview", name:r.name, center:[(w+e)/2,(s+n)/2]}] : []);
    for (const label of labels) points.push({
      type: "Feature",
      properties: {
        id: `${r.id}-${label.id}`, name: translate(label.name),
        ...(regional ? {regionId:r.id, anchor:r.overviewAnchor ?? "center"} : {}),
        ...(r.originClassification ? {designation:r.originClassification.designation} : {}),
      },
      geometry: { type: "Point", coordinates: label.center },
    });
  }
  return points;
}

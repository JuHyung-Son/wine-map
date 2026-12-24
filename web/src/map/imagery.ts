import type { RasterSourceSpecification } from "maplibre-gl";

/** Esri's CDN answers browsers directly (CORS *), so no tile passes through our server. */
const SERVICE = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
/** Fills tiles Esri does not have from their parents (esriImagery.ts). */
export const ESRI_PROTOCOL = "esri-imagery";
export const ESRI_IMAGERY = {
  type: "raster",
  tiles: [`${SERVICE.replace("https", ESRI_PROTOCOL)}/{z}/{y}/{x}`],
  tileSize: 256,
  maxzoom: 18,
  attribution: "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community",
} satisfies RasterSourceSpecification;
/** Vosne-Romanée at z13, for the layer card. */
export const ESRI_THUMBNAIL = `${SERVICE}/13/2874/4208`;

import { text, translate, useLocale } from "../locale";
import { useEffect, useRef, useState } from "react";
import type { LayerToggles } from "../map/extraLayers";
import type { RegionConfig, RegionOverlay } from "../regions";
import { IGN_RELAY } from "../map/retry";
import type { Analysis, Basemap } from "../map/style";

const tile = (layer: string, ext: string) => `${IGN_RELAY}/wmts/${layer}/13/4208/2874.${ext}`;

/** Vosne-Romanée at z13, as each basemap draws it. */
const THUMB: Record<Basemap, string> = {
  atlas: "/atlas.svg",
  satellite: tile("ORTHOIMAGERY.ORTHOPHOTOS", "jpg"),
  plan: tile("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "png"),
};
/**
 * IGN sometimes fails a tile once (400) and serves it on the next request;
 * reload a failed thumbnail with a cache-busting param, up to 2 times.
 */
const retryImg = (e: React.SyntheticEvent<HTMLImageElement>) => {
  const img = e.currentTarget;
  const n = Number(img.dataset.retry ?? 0);
  if (n >= 2) return;
  img.dataset.retry = String(n + 1);
  const src = img.src.replace(/\?retry=\d+$/, "");
  setTimeout(() => (img.src = `${src}?retry=${n + 1}`), n === 0 ? 250 : 800);
};
export const BASEMAP_LABEL: Record<Basemap, string> = { satellite: "위성", atlas: "아틀라스", plan: "일반 지도" };
const ORDER: Basemap[] = ["satellite", "atlas", "plan"];

interface Props {
  inline?: boolean;
  value: Basemap;
  onChange: (b: Basemap) => void;
  analysis: Analysis;
  onAnalysis: (a: Analysis) => void;
  layers: LayerToggles;
  onLayers: (l: LayerToggles) => void;
  /** what differs by region: area label, available data, terrain tools */
  region: RegionConfig;
}

const ANALYSIS: [Analysis, string, string][] = [
  ["none", "없음", "linear-gradient(135deg, #ece6da, #f8f4ec)"],
  ["slope", "경사", "linear-gradient(90deg, #ffeda0, #feb24c, #f03b20, #a50f15)"],
  ["aspect", "향", "conic-gradient(#3b6fb6, #4fa3c7, #f2c14e, #f08a3c, #d9534f, #b05aa7, #6a5acd, #4a6fa5, #3b6fb6)"],
];

type Overlay = "buildings3d" | "vineyards" | "parcels" | "grades" | "lieuxdits" | "soil" | "hydro" | "domaines" | "crus";

/** [toggle, label, hint, disabled]; region data decides the label and what is available. */
const overlays = (r: RegionConfig): [Overlay, string, string, boolean][] => {
  const has = (o: RegionOverlay) => r.overlays.includes(o);
  return [
    ["grades", r.areaLabel, r.areaHint ?? (r.legendLayers.length ? "" : "이 산지 데이터 없음"), false],
    ["crus", "크뤼 명칭", has("crus") ? "마을 단위 그랑·프르미에 크뤼" : "이 산지 데이터 없음", !has("crus")],
    ["vineyards", "포도밭 경계·위치", "수록된 포도밭", false],
    ["parcels", "포도밭 필지", "토스카나·포르투갈·캘리포니아 · 줌 12+", false],
    ["lieuxdits", "리외디 경계·이름", has("lieuxdits") ? "줌 12+" : "이 산지 데이터 없음", !has("lieuxdits")],
    ["soil", "토양 (지표 지질)", has("soil") ? "줌 10+" : "이 산지 데이터 없음", !has("soil")],
    ["hydro", "하천·수면", has("hydro") ? "" : "이 산지 데이터 없음", !has("hydro")],
    // One global producer source, independent of the selected region.
    ["domaines", "생산자 위치", "축척 1km 이하", false],
    ["buildings3d", "3D 건물", "기울기 15° · 줌 13.5+", false],
  ];
};

/**
 * Google-Maps-style layer tile: a click opens the layer card (basemap,
 * overlays, terrain analysis).
 */
export function LayerSwitcher({ value, onChange, analysis, onAnalysis, layers, onLayers, region, inline = false }: Props) {
  useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const thumbs = region.basemapProvider === "usgs" ? {
    atlas: THUMB.atlas,
    satellite: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/10/393/163",
    plan: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/10/393/163",
  } : THUMB;
  const other = value === "satellite" ? "plan" : "satellite";

  // IGN thumbnails take 1-3 s; fetch them before the card is first opened
  useEffect(() => {
    for (const src of Object.values(thumbs)) new Image().src = src;
  }, [region.basemapProvider]);

  // close on a click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`layers${inline ? " layers-inline" : ""}${open ? " open" : ""}`} ref={root}>
      {!inline && <button className="layer-tile" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="layer-card" aria-label={translate("레이어")} title={translate("레이어")}>
        <img key={other} src={thumbs[other]} alt="" width={68} height={68} onError={retryImg} />
        <span>{translate("레이어")}</span>
      </button>}
      {text((inline || open) && (
        <div className="layer-card" id={inline ? undefined : "layer-card"} role={inline ? undefined : "dialog"} aria-label={translate("레이어")}>
          <h4>{translate("배경")}</h4>
          <div className="layer-group" role="radiogroup" aria-label={translate("배경 지도")}>
            {text(ORDER.map((b) => (
              <button key={b} role="radio" aria-checked={value === b} className={value === b ? "on" : ""} onClick={() => onChange(b)}>
                <img src={thumbs[b]} alt="" width={52} height={52} onError={retryImg} />
                <span>{text(BASEMAP_LABEL[b])}</span>
              </button>
            )))}
          </div>
          <h4>{translate("겹쳐 보기")}</h4>
          <div className="layer-checks">
            {text(overlays(region).map(([k, label, hint, off]) => (
              <label key={k} className={`check${off ? " off" : ""}`}>
                <input type="checkbox" disabled={off} checked={!off && layers[k]} onChange={(e) => onLayers({ ...layers, [k]: e.target.checked })} />
                {text(label)}
                {text(hint && <span className="muted"> {text(hint)}</span>)}
              </label>
            )))}
            <label className="slider">
              <span>{translate("면 불투명도")} {Math.round(layers.fillOpacity * 100)}%</span>
              <input type="range" min={0} max={100} value={Math.round(layers.fillOpacity * 100)}
                aria-label={translate("면 불투명도")}
                onChange={e => onLayers({ ...layers, fillOpacity: e.target.valueAsNumber / 100 })} />
            </label>
            {/* always laid out (disabled when soil is off) so the card keeps its height */}
            <label className={`slider${layers.soil ? "" : " off"}`}>
              <span>{translate("토양 투명도")}</span>
              <input
                type="range"
                min={0.2}
                max={0.9}
                step={0.05}
                value={layers.soilOpacity}
                disabled={!layers.soil}
                onChange={(e) => onLayers({ ...layers, soilOpacity: +e.target.value })}
                aria-label={translate("토양 레이어 불투명도")}
              />
            </label>
          </div>
          {text(region.terrain.analysis && (
            <>
              <h4>{translate("지형 분석")}</h4>
              <div className="layer-group" role="radiogroup" aria-label={translate("지형 분석")}>
                {text(ANALYSIS.map(([a, label, bg]) => (
                  <button key={a} role="radio" aria-checked={analysis === a} className={analysis === a ? "on" : ""} onClick={() => onAnalysis(a)}>
                    <i style={{ background: bg }} />
                    <span>{text(label)}</span>
                  </button>
                )))}
              </div>
            </>
          ))}
        </div>
      ))}
    </div>
  );
}

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import { DEFAULT_LAYERS } from "../map/extraLayers";
import { REGIONS } from "../regions";
import { LayerSwitcher } from "./LayerSwitcher";

afterEach(() => setLocale("ko"));

it.each([
  ["en", "Atlas", "Fill opacity"],
  ["ko", "아틀라스", "면 불투명도"],
  ["ja", "アトラス", "塗りの不透明度"],
] as const)("renders the Atlas choice and fill slider in %s", async (lang, atlas, label) => {
  await setLocale(lang);
  const html = renderToStaticMarkup(<LayerSwitcher inline value="atlas" onChange={()=>{}}
    analysis="none" onAnalysis={()=>{}} region={REGIONS.napa}
    layers={{...DEFAULT_LAYERS,fillOpacity:0.37}} onLayers={()=>{}} />);
  expect(html).toContain('aria-checked="true"');
  expect(html).toContain('>'+atlas+'<');
  const slider = html.match(/<input[^>]+type="range"[^>]*>/g)?.find(input=>input.includes(label));
  expect(slider).toContain('min="0"');
  expect(slider).toContain('max="100"');
  expect(slider).toContain('value="37"');
});

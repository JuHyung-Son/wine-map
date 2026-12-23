// Mirrors the Source Sans Pro glyph ranges used by the map (ours and the
// former Plan IGN style) from the IGN Géoplateforme into public/fonts, so labels do
// not wait on a third-party glyph server. Source Sans Pro is SIL OFL 1.1.
// Hangul is not mirrored: MapLibre draws it from local system fonts.
//   node scripts/fetch-glyphs.mjs
import { mkdirSync, writeFileSync, existsSync } from "node:fs";

const SRC = "https://data.geopf.fr/annexes/ressources/vectorTiles/fonts";
const STACKS = ["Source Sans Pro Regular", "Source Sans Pro Italic", "Source Sans Pro Bold", "Source Sans Pro Semibold", "Source Sans Pro"];
// Latin, Latin-1, Latin Extended A/B, IPA/spacing, Greek, Latin Extended
// Additional, general punctuation, currency/letterlike and mathematical symbols (≈).
const RANGES = [0, 256, 512, 768, 7680, 7936, 8192, 8448, 8704];

let kept = 0;
for (const stack of STACKS) {
  const dir = new URL(`../public/fonts/${stack}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const start of RANGES) {
    const name = `${start}-${start + 255}.pbf`;
    const file = new URL(name, dir);
    if (existsSync(file)) {
      kept++;
      continue;
    }
    const res = await fetch(`${SRC}/${encodeURIComponent(stack)}/${name}`);
    if (!res.ok) {
      console.warn(`${stack} ${name}: ${res.status}`);
      continue;
    }
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    kept++;
  }
}
console.log(`${kept} glyph files in public/fonts`);

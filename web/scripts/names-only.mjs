// New Zealand and South Africa, whose official boundaries have no open licence: names are drawn before any
// selection and open their panel from the map, the search box and a link, while no area is ever drawn.
//   CHROME=… node web/scripts/names-only.mjs [baseURL] [shot dir] [check,check]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
const shots = process.argv[3] ?? ".tmp/shots";
const only = process.argv[4]?.split(",");
mkdirSync(shots, { recursive: true });
const NZ = ["marlborough", "central-otago", "hawkes-bay", "new-zealand"], ZA = ["stellenbosch", "swartland", "walker-bay", "south-africa"];
const IDS = [...NZ, ...ZA];
const browser = await launch();

const open = async (query, options = { viewport: { width: 1440, height: 900 } }) => {
  const page = await browser.newPage(options), errors = [], tiles = new Map();
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => {
    if (r.url().includes("/data/") && r.status() >= 400) errors.push(r.status() + " " + r.url());
    const tile = r.url().match(/\/(?:tiles|ign\/maps)\/([^/]+)\//)?.[1];
    if (tile && r.ok()) tiles.set(tile, (tiles.get(tile) ?? 0) + 1);
  });
  await page.goto(`${base}/?debug&${query}`);
  await ready(page);
  return { page, errors, tiles };
};
const ready = page => page.waitForFunction(() => window.__map?.getSource("regions") && !window.__map.isMoving());
const shot = async (page, name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${shots}/${name}.png` }); };
const view = async (page, center, zoom, rest = {}) => { await page.evaluate(o => window.__map.jumpTo(o), { center, zoom, ...rest }); await ready(page); };
/** Drawn features of the new files: names by source, and any fill or line, which there must never be. */
const drawn = page => page.evaluate(ids => {
  const all = window.__map.queryRenderedFeatures(), own = all.filter(f => ids.some(id => f.source === id + "-boundary" || f.source === id + "-wards"));
  // "regions" carries the translated name of each region. The selection line of a picked point draws nothing.
  return { names: [...new Set([...own, ...all.filter(f => f.source === "regions")].filter(f => f.layer.type === "symbol").map(f => f.properties.name))],
    areas: own.filter(f => f.layer.type !== "symbol" && !f.layer.id.endsWith("-pick")).length };
}, IDS);
const waitNames = async (page, wanted) => {
  let last;
  for (let i = 0; i < 100; i++) {
    last = await drawn(page);
    assert.equal(last.areas, 0, "an area is drawn");
    if (wanted.every(n => last.names.includes(n))) return last.names;
    await page.waitForTimeout(200);
  }
  throw new Error(`missing ${wanted.filter(n => !last.names.includes(n))}; drawn: ${last.names}`);
};
const centered = (page, [lng, lat], within) => page.waitForFunction(([lng, lat, d]) => {
  const c = window.__map.getCenter();
  return !window.__map.isMoving() && Math.abs(c.lng - lng) < d && Math.abs(c.lat - lat) < d;
}, [lng, lat, within]);
const panel = (page, name) => page.locator("header.place-head h2", { hasText: name }).first().waitFor();
const NOTE = "does not draw the official boundaries";

const checks = {
  // Each region from its own menu view, before anything is selected.
  async regions() {
    const expected = {
      marlborough: ["말보로"], "central-otago": ["센트럴 오타고"], "hawkes-bay": ["혹스 베이"], "new-zealand": ["Northland", "Auckland", "Gisborne", "Nelson", "Canterbury"],
      stellenbosch: ["스텔렌보스"], swartland: ["스와틀랜드"], "walker-bay": ["워커 베이"], "south-africa": ["Western Cape", "Elgin", "Plettenberg Bay"],
    };
    await Promise.all([IDS.slice(0, 4), IDS.slice(4)].map(async list => {
      for (const id of list) {
        const { page, errors } = await open(`lang=ko&region=${id}`);
        const names = await waitNames(page, expected[id]);
        const box = await page.evaluate(() => window.__map.getBounds().toArray().flat());
        console.log(id, "ok", names.length, "names; view", box.map(v => +v.toFixed(1)).join(" "));
        await shot(page, id);
        assert.deepEqual(errors, []);
        await page.close();
      }
    }));
  },
  // Move without choosing a region: names of both countries belong to the shared map.
  async roam() {
    const { page, errors } = await open("lang=ko&region=burgundy");
    await view(page, [169.3, -45.1], 9);
    await waitNames(page, ["센트럴 오타고", "Bannockburn"]);
    await view(page, [18.86, -33.92], 11.3);
    await waitNames(page, ["Bottelary", "Banghoek", "Vlottenburg"]);
    await view(page, [18.81, -33.56], 12);
    await waitNames(page, ["Paardeberg/Perdeberg", "Paardeberg South"]);
    await shot(page, "stellenbosch-wards");
    await view(page, [19.25, -34.32], 11);
    await waitNames(page, ["Upper Hemel-en-Aarde Valley", "Bot River"]);
    // Names that crowd each other out on the overview are all there closer in.
    await view(page, [19.4, -33.7], 9);
    await waitNames(page, ["Worcester", "Robertson", "Paarl", "Franschhoek"]);
    await view(page, [27.9, -25.9], 9);
    await waitNames(page, ["Lanseria"]);
    assert.deepEqual(errors, []);
    await page.close();
  },
  async click() {
    const { page, errors } = await open("lang=en&region=central-otago");
    await view(page, [169.158, -45.0893], 10);
    await waitNames(page, ["Bannockburn"]);
    const at = await page.evaluate(() => { const p = window.__map.project([169.15795, -45.08925]); const r = window.__map.getCanvas().getBoundingClientRect(); return [p.x + r.x, p.y + r.y]; });
    await page.mouse.click(...at);
    await panel(page, "Bannockburn");
    const text = await page.locator("body").innerText();
    assert.ok(text.includes(NOTE) && text.includes("Within"), "the panel does not explain the missing boundary");
    await shot(page, "click-bannockburn");
    await page.locator("header.place-head button").first().click();
    await page.locator("header.place-head h2", { hasText: "Bannockburn" }).waitFor({ state: "detached" });
    await waitNames(page, ["Bannockburn"]);
    assert.deepEqual(errors, []);
    await page.close();
  },
  async search() {
    const { page, errors } = await open("lang=en&region=burgundy");
    const search = page.getByRole("combobox").first();
    // A placed name, a ward without a place of its own, and a name with nowhere to go.
    for (const [query, at] of [["Cape South Coast", null], ["Waiheke Island", [175.1065, -36.805]], ["Devon Valley", [18.8668, -33.9346]]]) {
      const before = await page.evaluate(() => window.__map.getCenter().toArray());
      await search.fill(query);
      const option = page.getByRole("option").filter({ hasText: query }).first();
      await option.waitFor();
      await option.click();
      await panel(page, query);
      assert.ok((await page.locator("body").innerText()).includes(NOTE), query);
      if (at) await centered(page, at, 0.2);
      else {
        await page.waitForTimeout(1500);
        const after = await page.evaluate(() => window.__map.getCenter().toArray());
        assert.ok(Math.hypot(after[0] - before[0], after[1] - before[1]) < 0.3, "the map moved without a place");
      }
      await shot(page, "search-" + query.toLowerCase().replaceAll(" ", "-"));
      assert.equal(await page.getByText(/Kept highlights/).count(), 0, "a highlight is kept for a name");
      // The region buttons are behind the panel.
      await page.locator("header.place-head button").first().click();
      if (!at) await page.getByRole("button", { name: /Burgundy/ }).first().waitFor({ timeout: 5000 });
    }
    assert.deepEqual(errors, []);
    await page.close();
  },
  // Region change keeps the background, and a reload restores it.
  async background() {
    const { page, errors, tiles } = await open("lang=ko&region=marlborough");
    const has = id => page.evaluate(id => window.__map.getStyle().layers.some(l => l.id.includes(id)), id);
    await page.waitForFunction(() => window.__map.areTilesLoaded(), null, { timeout: 30000 }).catch(() => {});
    console.log("tiles", JSON.stringify([...tiles]));
    const first = await has("nz-imagery") ? "nz-imagery" : "nz-plan";
    assert.ok(await has(first));
    await page.goto(`${base}/?debug&lang=ko&region=stellenbosch`);
    await ready(page);
    assert.ok(await has(first.replace("nz-", "za-")), "the background changed with the region");
    await page.reload();
    await ready(page);
    assert.ok(await has(first.replace("nz-", "za-")), "the background changed on reload");
    await waitNames(page, ["스텔렌보스"]);
    assert.deepEqual(errors, []);
    await page.close();
  },
  async terrain() {
    for (const [id, center] of [["central-otago", [169.15, -45.05]], ["stellenbosch", [18.93, -33.93]]]) {
      const { page, errors, tiles } = await open(`lang=en&region=${id}`);
      const button = page.getByRole("button", { name: /3D/ }).first();
      await button.waitFor();
      assert.ok(await button.isEnabled(), id + ": 3D is off; is its terrain archive in the server's data directory?");
      await button.click();
      await view(page, center, 12, { pitch: 65, bearing: 30 });
      await page.waitForFunction(p => window.__map.getTerrain() && window.__map.queryTerrainElevation(p) > 50, center, { timeout: 30000 });
      console.log(id, "elevation", await page.evaluate(p => Math.round(window.__map.queryTerrainElevation(p)), center), "tiles", tiles.get(id + "-terrain"));
      assert.ok(tiles.get(id + "-terrain") > 0);
      await page.waitForTimeout(2500);
      await shot(page, id + "-3d");
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
  async phone() {
    for (const [lang, id, name] of [["en", "hawkes-bay", "Hawke's Bay"], ["ja", "new-zealand", "Auckland"], ["en", "walker-bay", "Walker Bay"], ["ja", "south-africa", "Western Cape"]]) {
      const { page, errors } = await open(`lang=${lang}&region=${id}`, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await waitNames(page, [name]);
      const text = await page.evaluate(() => document.body.innerText);
      assert.ok(!/[가-힣]/.test(text.replaceAll("한국어", "")), `${id} ${lang}: Korean left in ` + text.match(/.*[가-힣].*/)?.[0]);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + " overflows on a phone");
      await shot(page, `${id}-mobile-${lang}`);
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
};

try {
  // Independent pages, two at a time: more would slow the map down enough to time out.
  const names = Object.keys(checks).filter(n => !only || only.includes(n)), failed = [];
  await Promise.all([0, 1].map(async () => {
    for (let name; (name = names.shift());) {
      try { await checks[name](); console.log("PASS", name); } catch (e) { failed.push(name); console.error("FAIL", name, e.message); }
    }
  }));
  assert.deepEqual(failed, []);
} finally {
  await browser.close();
}

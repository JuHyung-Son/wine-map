// CHROME=... node web/scripts/singlefile.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
import { regions, cellarURL, overviewURL } from "../src/singlefile/data.ts";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.equal(new URL(base).hostname, "127.0.0.1");
const browser = await launch();
try {
  for (const [width, height] of [[1180, 820], [820, 1180]]) {
    const page = await browser.newPage({viewport: {width, height}, hasTouch: true});
    const errors = [], tiles = new Set();
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.on("response", r => {
      const path = new URL(r.url()).pathname;
      if (r.status() >= 400) errors.push(path + " " + r.status());
      if (r.status() === 200) tiles.add(path.split("/").slice(0, -3).join("/"));
    });
    const idle = async () => {
      await page.waitForFunction(() => {
        const m = window.__map;
        return m?.loaded() && !m.isMoving() && m.areTilesLoaded() && !document.querySelector(".dimension").disabled;
      });
      assert.deepEqual(errors, []);
      const labels = await page.evaluate(() => {
        const visible = [...document.querySelectorAll(".pin:not([hidden]) span")].filter(e => getComputedStyle(e).visibility === "visible");
        const boxes = visible.map(e => e.getBoundingClientRect());
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i+1)) {
            if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) throw Error("Label collision");
          }
        }
        return visible.map(e => e.textContent);
      });
      assert.ok(labels.length);
      assert.equal(new Set(labels).size, labels.length);
      return labels;
    };
    const shot = name => page.screenshot({path: `.tmp/singlefile-${width}-${name}.png`});
    const heading = name => page.getByRole("heading", {name, exact: true, level: 1}).waitFor();
    const tab = async (name, title = name) => {
      await page.locator("nav").getByRole("button", {name, exact: true}).tap();
      await heading(title);
      return idle();
    };
    const links = async expected => {
      const actual = await page.locator("aside a").evaluateAll(anchors => anchors.map(a => [a.href, a.target, a.rel]));
      assert.deepEqual(actual, expected.map(url => [url, "_blank", "noopener noreferrer"]));
    };
    const focus = async pin => {
      await page.waitForFunction(([lng, lat]) => {
        const m = window.__map, c = m.getCenter();
        return m.getZoom() > 11.9 && Math.abs(c.lng-lng) < 0.001 && Math.abs(c.lat-lat) < 0.001;
      }, pin.coordinates);
      await idle();
      assert.ok((await page.locator(".pin[aria-pressed=true]").getAttribute("aria-label")).includes(pin.name));
      assert.equal(await page.locator("article button[aria-pressed=true] strong").count(), 1);
    };
    try {
      const response = await page.goto(base + "/demo/singlefile?debug");
      assert.equal(response.status(), 200);
      assert.equal(response.headers()["x-robots-tag"], "noindex, nofollow");
      await idle();
      assert.equal((await page.reload()).status(), 200);
      assert.ok((await idle()).includes("Cellar Door & Singlefile Vineyard"));
      assert.equal(await page.title(), "Singlefile Wines — Great Southern Interactive Map (Preview Demo)");
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
      await heading("Denmark Cellar Door");
      await links([cellarURL, ...regions[0].vineyards[0].wines.map(w => w[1])]);
      assert.ok(tiles.has("/tiles/great-southern-terrain") && tiles.has("/ign/maps/world"));
      assert.ok(await page.evaluate(() => window.__map.getTerrain() && window.__map.getPitch() > 40));
      assert.equal(await page.locator("nav").evaluate(n => n.scrollWidth <= n.clientWidth), true);
      await shot("cellar");
      if (height > width) {
        await page.locator(".handle").tap();
        assert.ok(await page.locator(".content").isHidden());
        await page.locator(".handle").tap();
      }
      for (const mode of ["2D", "3D"]) {
        await page.getByRole("button", {name: mode, exact: true}).tap();
        await idle();
        assert.equal(await page.evaluate(() => !!window.__map.getTerrain() && window.__map.getPitch() > 20), mode === "3D");
      }
      for (const region of regions) {
        console.log(width, region.name);
        const labels = await tab("Overview", "Great Southern");
        assert.deepEqual(labels.sort(), regions.map(r => r.name).sort());
        await links([overviewURL]);
        await shot("overview");
        // Find an exposed part of the polygon, not the marker at its centre.
        const xy = await page.evaluate(name => {
          const map = window.__map, canvas = map.getCanvas(), rect = canvas.getBoundingClientRect();
          const feature = map.queryRenderedFeatures({layers: ["areas"]}).find(f => f.properties.name === name);
          const [w,s,e,n] = feature.properties.bbox;
          for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
            const p = map.project([w+(e-w)*i/10, s+(n-s)*j/10]);
            p.x = Math.round(p.x);
            p.y = Math.round(p.y);
            const x = p.x + rect.left, y = p.y + rect.top;
            if (document.elementFromPoint(x,y) !== canvas) continue;
            if (map.queryRenderedFeatures(p, {layers:["areas"]})[0]?.properties.name === name) return [x,y];
          }
        }, region.name);
        assert.ok(xy);
        await page.mouse.click(...xy);
        console.log("polygon", xy, await page.locator("h1").textContent());
        await heading(region.name);
        await idle();
        assert.equal(await page.evaluate(() => window.__map.queryRenderedFeatures({layers:["selected"]})[0]?.properties.name), region.name);
        await links([region.story, ...region.vineyards.flatMap(v => v.wines.map(w => w[1]))]);
        await shot(region.name);
        for (const pin of region.vineyards) {
          await page.locator(".pin").filter({visible:true}).and(page.getByRole("button", {name: pin.name})).tap();
          await focus(pin);
          await tab(region.name);
          await page.locator("article button").filter({hasText: pin.name}).tap();
          await focus(pin);
          await tab(region.name);
        }
      }
      await tab("Cellar Door", "Denmark Cellar Door");
      assert.deepEqual(errors, []);
      console.log(width, height, "OK");
    } finally {
      if (errors.length) console.error(errors);
      await page.close();
    }
  }
} finally {
  await browser.close();
}

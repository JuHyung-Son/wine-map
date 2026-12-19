// CHROME=... node web/scripts/singlefile.mjs http://127.0.0.1:8090
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
import { regions, cellarURL, overviewURL } from "../src/singlefile/data.ts";

const base = process.argv[2] ?? "http://127.0.0.1:8090";
assert.equal(new URL(base).hostname, "127.0.0.1");
const browser = await launch();
try {
  for (const [width, height] of [[1180, 820], [820, 1180], [390, 844]]) {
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
        const controls = document.querySelector(".map-controls").getBoundingClientRect();
        for (const el of [...visible, ...document.querySelectorAll(".pin:not([hidden]), header, aside, .maplibregl-ctrl-attrib")]) {
          const b = el.getBoundingClientRect();
          if (b.left < controls.right && b.right > controls.left && b.top < controls.bottom && b.bottom > controls.top)
            throw Error("Controls overlap " + el.className);
        }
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
    const shot = async name => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => img.decode()));
        for (const el of document.querySelectorAll("nav button, .content, .wine, .pin:not([hidden]), .map-controls button")) {
          if (el.scrollWidth > el.clientWidth && !el.matches(".pin")) throw Error("Overflow: " + el.className);
          if (el.offsetHeight < 44 || el.offsetWidth < 44) throw Error("Small touch target: " + el.className);
        }
      });
      await page.screenshot({path: `shots/${width}-${name.replaceAll(" ", "-")}.png`});
    };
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
      assert.equal(response.headers()["content-security-policy"], "frame-ancestors 'self'");
      assert.equal(response.headers()["x-frame-options"], "SAMEORIGIN");
      assert.equal(response.headers()["x-robots-tag"], "noindex, nofollow");
      await idle();
      assert.equal((await page.reload()).status(), 200);
      assert.ok((await idle()).includes("Cellar Door & Singlefile Vineyard"));
      assert.equal(await page.title(), "Singlefile Wines — Great Southern Interactive Map (Preview Demo)");
      assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
      await heading("Denmark Cellar Door");
      await links([cellarURL, ...regions[0].vineyards[0].wines.map(w => w.productUrl)]);
      assert.ok(tiles.has("/tiles/great-southern-terrain") && tiles.has("/ign/maps/world"));
      assert.ok(await page.evaluate(() => window.__map.getTerrain() && window.__map.getPitch() > 40));
      assert.equal(await page.locator("nav").evaluate(n => n.scrollWidth <= n.clientWidth), true);
      await shot("Cellar Door");
      if (height > width) {
        await page.locator(".handle").tap();
        assert.ok(await page.locator(".content").isHidden());
        await page.locator(".handle").tap();
      }
      const control = name => page.locator(".map-controls").getByRole("button", {name, exact: true});
      const zoom = () => page.evaluate(() => window.__map.getZoom());
      const startZoom = await zoom();
      await control("Zoom in").tap();
      await idle();
      assert.ok(await zoom() > startZoom);
      await control("Zoom out").tap();
      await idle();
      assert.ok(Math.abs(await zoom() - startZoom) < 0.01);
      const camera = () => page.evaluate(() => {
        const m = window.__map;
        return [!!m.getTerrain(), m.getPitch(), m.getBearing()];
      });
      for (const mode of ["2D", "3D"]) {
        await control(mode).tap();
        await idle();
        const home = [mode === "3D", mode === "3D" ? 50 : 0, 0];
        assert.deepEqual(await camera(), home);
        await page.evaluate(() => window.__map.jumpTo({pitch: 80, bearing: 45}));
        await idle();
        assert.deepEqual(await camera(), [mode === "3D", mode === "3D" ? 75 : 0, 45]);
        const compass = control("Reset north and tilt");
        const angle = await compass.locator("svg").evaluate(el => {
          const matrix = new DOMMatrix(getComputedStyle(el).transform);
          return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
        });
        assert.ok(Math.abs(angle + 45) < 0.01);
        await compass.tap();
        await idle();
        assert.deepEqual(await camera(), home);
      }
      await page.evaluate(() => {
        const map = window.__map;
        window.flights = [];
        map.on("movestart", () => window.flights.push([]));
        map.on("move", () => window.flights.at(-1).push([map.getCenterElevation(), map.getBearing()]));
      });
      for (const region of regions) {
        console.log(width, region.name);
        const labels = await tab("Overview", "Great Southern");
        assert.deepEqual(labels.sort(), regions.map(r => r.name).sort());
        await links([overviewURL]);
        await shot("Overview");
        if (width < 600) {
          // At phone scale the touch target can cover the entire polygon.
          await page.locator(".pin span").filter({hasText: region.name, visible: true}).tap();
        } else {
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
        }
        await heading(region.name);
        await idle();
        assert.equal(await page.evaluate(() => window.__map.queryRenderedFeatures({layers:["selected"]})[0]?.properties.name), region.name);
        await links([region.story, ...region.vineyards.flatMap(v => v.wines.map(w => w.productUrl))]);
        const bottles = await page.locator(".wine img").evaluateAll(images => images.map(i => i.src));
        assert.deepEqual(bottles, region.vineyards.flatMap(v => v.wines.map(w => w.bottleImage)));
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
      const flights = await page.evaluate(() => window.flights);
      assert.ok(flights.some(samples => samples.length > 2));
      for (const samples of flights) {
        // At rest MapLibre re-clamps the centre to the final terrain height.
        for (const [elevation, bearing] of samples.slice(0, -1)) {
          assert.equal(bearing, 0);
          assert.equal(elevation, samples[0][0]);
        }
      }
      await page.route("https://cdn.shopify.com/**", route => route.fulfill({contentType: "image/png", body: ""}));
      await page.reload();
      await page.waitForFunction(() => document.querySelectorAll(".wine .bottle svg").length === 2);
      await links([cellarURL, ...regions[0].vineyards[0].wines.map(w => w.productUrl)]);
      console.log(width, height, "OK");
    } finally {
      if (errors.length) console.error(errors);
      await page.close();
    }
  }
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { launch } from "./browser.mjs";
const browser=await launch();
const base=process.argv[2]??"http://127.0.0.1:8090";
await mkdir(".tmp/shots",{recursive:true});
try {
 for (const mobile of [false,true]) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},locale:mobile?"en-US":"ko-KR"});
  const errors=[],requests=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(r.url().includes("canopy")) requests.push(r.url());});
  await page.goto(base+"/?debug");
  await page.waitForFunction(()=>window.__map?.isStyleLoaded(),null,{timeout:60000});
  assert.equal(requests.length,0,"forest assets stay lazy in 2D");
  await page.locator(".layer-tile").click();
  const labels = mobile ? ["Building heights", "Trees & forest"] : ["건물 높이", "나무·숲"];
  for (const label of labels) assert.equal(await page.locator(".check").filter({hasText:label}).count(),0);
  const lieux = page.locator(".check").filter({hasText:mobile ? "Lieu-dit boundaries" : "리외디 경계"}).locator("input");
  assert.equal(await lieux.isChecked(),true);
  await lieux.uncheck();
  await page.waitForFunction(()=>window.__map.getLayoutProperty("ld-line","visibility")==="none");
  await lieux.check();
  await page.waitForFunction(()=>window.__map.getLayoutProperty("ld-line","visibility")==="visible");
  await page.keyboard.press("Escape");
  const toggle=async()=>{
    await page.locator(".terrain-ctrl button").click();
    await page.waitForFunction(()=>!window.__map.isMoving());
  };
  await toggle();
  await page.evaluate(()=>window.__map.jumpTo({center:[4.934,47.164],zoom:15,pitch:55}));
  console.log("pilot camera",await page.evaluate(()=>({z:window.__map.getZoom(),p:window.__map.getPitch()})));
  await page.waitForFunction(()=>window.__map?.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")),null,{timeout:60000});
  console.log("layer added");
  await page.waitForFunction(()=>window.__map.getLayoutProperty("buildings-3d","visibility")==="visible");
  await page.waitForFunction(()=>{const m=window.__map;return m.areTilesLoaded()&&!m.isMoving()&&m.getPitch()>=20&&m.getZoom()>=14},null,{timeout:90000});
  await page.waitForTimeout(2000);
  console.log(mobile?"mobile":"desktop",await page.evaluate(()=>({zoom:window.__map.getZoom(),pitch:window.__map.getPitch(),terrain:window.__map.getTerrain(),center:window.__map.getCenter()})));
  await page.screenshot({path:`.tmp/shots/canopy-${mobile?"mobile-en":"desktop-ko"}.png`});
  assert.equal(await page.locator(".canopy-notice").count(),0);
  assert.equal(await page.locator(".canopy-error").count(),0);
  // Visit widely separated Grand Cru areas; old grids must leave the map.
  const sets=[];
  for (const [name,center] of [["chablis",[3.801,47.818]],["montrachet",[4.738,46.945]],["corton",[4.862,47.084]],["vosne",[4.934,47.164]]]) {
    await page.evaluate(center=>window.__map.jumpTo({center,zoom:15.5,pitch:55}),center);
    await page.waitForFunction(()=>window.__map.areTilesLoaded()&&!window.__map.isMoving()&&window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")),null,{timeout:90000});
    await page.waitForTimeout(1500);
    const ids=await page.evaluate(()=>window.__map.getLayersOrder().filter(id=>id.startsWith("lidar-canopy-")));
    assert(ids.length>0 && ids.length<59);
    if(sets.length) assert(!ids.some(id=>sets.at(-1).includes(id)),"previous area's GPU layers released");
    sets.push(ids);console.log(name,mobile,ids);
    await page.screenshot({path:`.tmp/shots/canopy-${name}-${mobile?"mobile-en":"desktop-ko"}.png`});
  }
  await page.evaluate(()=>window.__map.jumpTo({zoom:12}));
  await page.waitForFunction(()=>!window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")));
  await page.evaluate(()=>window.__map.jumpTo({zoom:15.5}));
  await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")));
  if (!mobile) {
    // A style replacement must reattach the custom layer.
    await page.locator(".layer-tile").click();
    await page.getByRole("radio",{name:"아틀라스",exact:true}).click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>window.__map.isStyleLoaded()&&window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")),null,{timeout:60000});
    await page.locator(".layer-tile").click();
    await page.getByRole("radio",{name:"경사",exact:true}).click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>!window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")));
    assert.equal(await page.locator(".canopy-error").count(),0);
    await page.locator(".layer-tile").click();
    await page.getByRole("radio",{name:"없음",exact:true}).click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")),null,{timeout:60000});
    // Compare render events during the same three-second rotation, not rAF callbacks.
    const measure=()=>page.evaluate(()=>new Promise(resolve=>{
      const m=window.__map;let n=0;const start=performance.now();
      const render=()=>n++;m.on("render",render);
      m.once("moveend",()=>{m.off("render",render);resolve(Math.round(n*1000/(performance.now()-start)));});
      m.easeTo({bearing:m.getBearing()+25,duration:3000,easing:t=>t});
    }));
    console.log("canopy render fps",await measure());
    await toggle();
    console.log("terrain-off render fps",await measure());
    await page.route(/\/api\/canopy\/.*json/,route=>route.fulfill({status:503,body:"unavailable"}));
    await toggle();
    await page.waitForFunction(()=>document.querySelector(".canopy-error")?.textContent.includes("불러오지 못했습니다"));
    await page.unroute(/\/api\/canopy\/.*json/);
    await toggle();
    await page.route(/\/api\/canopy\/\d{4}-\d{4}\.json/,route=>route.fulfill({status:503,body:"unavailable"}));
    await toggle();
    await page.waitForFunction(()=>document.querySelector(".canopy-error")?.textContent.includes("불러오지 못했습니다"));
    await page.unroute(/\/api\/canopy\/\d{4}-\d{4}\.json/);
    await toggle(); await toggle();
    await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")),null,{timeout:60000});
  }
  await toggle();
  await page.waitForFunction(()=>!window.__map.getLayersOrder().some(id=>id.startsWith("lidar-canopy-")));
  await page.waitForFunction(()=>window.__map.getLayoutProperty("buildings-3d","visibility")==="none");
  if (!mobile) {
    await page.getByRole("radio",{name:"보르도",exact:true}).click();
    await page.locator(".layer-tile").click();
    assert.equal(await page.locator(".check").filter({hasText:"나무·숲"}).count(),0);
    assert.equal(await page.locator(".canopy-notice").count(),0);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
} finally {await browser.close();}

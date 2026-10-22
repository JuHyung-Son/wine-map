import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
await mkdir('.tmp/shots/ribera-3d',{recursive:true});
const browser=await launch();
try {
 for(const lang of ['ko','en']) {
  const context=await browser.newContext({viewport:{width:390,height:740},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[],failedDEM=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().includes('/ribera-terrain/')&&!r.ok())failedDEM.push(`${r.status()} ${r.url()}`);});
  await page.goto(`${base}/?debug&lang=${lang}`);
  await page.waitForFunction(()=>window.__map?.getLayer('aoc-fill'),null,{timeout:120000});
  const select=async(name)=>{
   await page.locator('.region-explore').tap();
   await page.getByRole('radio',{name,exact:true}).tap();
   await page.locator('.region-sheet header button').tap();
   await page.waitForFunction(()=>!window.__map.isMoving());
  };
  await select(lang==='ko'?'리베라 델 두에로':'Ribera del Duero');
  await page.waitForFunction(()=>window.__map.getStyle().sources.terrain?.tiles?.[0].includes('ribera-terrain'),null,{timeout:30000});
  await page.evaluate(()=>{window.__lost=0;window.__map.getCanvas().addEventListener('webglcontextlost',()=>window.__lost++);});
  const button=page.locator('.terrain-ctrl button');
  for(const zoom of [14,16,18]) {
   await page.evaluate(zoom=>window.__map.jumpTo({center:[-3.696,41.67],zoom}),zoom);
   assert.equal(await button.isEnabled(),true);
   await button.tap();
   await page.waitForFunction(()=>window.__map.getTerrain()&&window.__map.getPitch()>50&&!window.__map.isMoving());
   await page.waitForFunction(()=>window.__map.isSourceLoaded('terrain')&&window.__map.areTilesLoaded(),null,{timeout:120000});
   const heights=await page.evaluate(()=>{
    const m=window.__map,c=m.getCenter();
    return [-.002,0,.002].map(dx=>m.queryTerrainElevation([c.lng+dx,c.lat]));
   });
   assert.ok(heights.every(h=>Number.isFinite(h)&&h>500&&h<2000),`real elevations: ${heights}`);
   assert.ok(Math.max(...heights)-Math.min(...heights)>1,`non-flat relief: ${heights}`);
   await page.evaluate(()=>window.__map.panBy([35,20],{duration:100}));
   await page.waitForFunction(()=>!window.__map.isMoving()&&window.__map.areTilesLoaded(),null,{timeout:120000});
   await page.screenshot({path:`.tmp/shots/ribera-3d/${lang}-${zoom}.png`});
   await button.tap();
   await page.waitForFunction(()=>!window.__map.getTerrain()&&window.__map.getPitch()===0&&!window.__map.isMoving());
   console.log(JSON.stringify({lang,zoom,heights}));
  }
  await select(lang==='ko'?'부르고뉴':'Burgundy');
  await page.waitForFunction(()=>!window.__map.getStyle().sources.terrain?.tiles?.[0].includes('ribera-terrain'));
  await select(lang==='ko'?'리베라 델 두에로':'Ribera del Duero');
  assert.equal(await button.isEnabled(),true);
  assert.equal(await page.evaluate(()=>window.__lost),0);
  await page.reload();
  await page.waitForFunction(()=>window.__map?.getLayer('aoc-fill'),null,{timeout:120000});
  await select(lang==='ko'?'리베라 델 두에로':'Ribera del Duero');
  await button.tap();
  await page.waitForFunction(()=>window.__map.getTerrain()&&window.__map.isSourceLoaded('terrain'),null,{timeout:120000});
  assert.deepEqual(errors,[]);assert.deepEqual(failedDEM,[]);
  // The listener belongs to the pre-reload map; page errors and live GL check cover reload.
  assert.equal(await page.evaluate(()=>window.__map.getCanvas().getContext('webgl2').isContextLost()),false);
  await context.close();
 }
 console.log('Ribera mobile KO/EN: real DEM, zoom 14/16/18, tap 3D/2D, pan, region switch and reload passed');
} finally {await browser.close();}

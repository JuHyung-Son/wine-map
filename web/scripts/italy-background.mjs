// Regression: French detail must not request/retry tiles over Italian vineyards.
// CHROME=... node web/scripts/italy-background.mjs http://127.0.0.1:8090
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.ok(new URL(base).hostname==='127.0.0.1','local checks only');
const browser=await launch(),errors=[],results=[];
mkdirSync('.tmp/shots/italy-background',{recursive:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${base}/?debug&lang=ko`);
 await page.waitForFunction(()=>window.__map?.isStyleLoaded());
 const settled=()=>page.waitForFunction(()=>!window.__map.isMoving()&&window.__map.areTilesLoaded(),null,{timeout:60000});
 await settled();
 // Keep Burgundy selected: coverage must follow the camera, not the region button.
 for(const [name,center] of [['barolo',[7.96,44.61]],['barbaresco',[8.08,44.70]],['chianti',[11.35,43.52]],['etna',[15.04,37.80]]]) {
  let french=0;
  const request=r=>{if(r.url().includes('/ign/wmts/'))french++;};
  page.on('request',request);
  const started=Date.now();
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:12}),center);
  await settled();
  page.off('request',request);
  assert.equal(french,0,`${name}: unexpected French detail requests`);
  assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).length>0),`${name}: missing labels`);
  results.push({name,ms:Date.now()-started,french});
  await page.screenshot({path:`.tmp/shots/italy-background/${name}.png`});
 }
 // French detail still renders after returning without changing region selection.
 let frenchLoaded=0;
 page.on('response',r=>{if(r.url().includes('/ign/wmts/')&&r.status()===200)frenchLoaded++;});
 await page.evaluate(()=>window.__map.jumpTo({center:[4.95,47.16],zoom:12.5}));
 await settled();
 assert.ok(frenchLoaded>0,'French imagery never loaded on return');
 assert.ok(await page.evaluate(()=>window.__map.isSourceLoaded('ortho')));
 assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['village-label','aoc-label']}).length>0),'Burgundy labels missing');
 await page.screenshot({path:'.tmp/shots/italy-background/burgundy.png'});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify(results,null,2));
} finally {await browser.close();}

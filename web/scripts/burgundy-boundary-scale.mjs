import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const browser=await launch();
try{
 for(const width of [1440,390]){
  const p=await browser.newPage({viewport:{width,height:1000}});
  await p.goto((process.argv[2]??'http://127.0.0.1:8099')+'/?debug&lang=ko');
  await p.waitForFunction(()=>window.__map?.getLayer('aoc-outline'));
  for(const [zoom,scale,visible] of [[9,'10 km',false],[11,'2 km',true],[11.5,'1 km',true],[13,'500 m',true]]){
   await p.evaluate(zoom=>window.__map.jumpTo({center:[4.80,47.00],zoom,pitch:0}),zoom);
   await p.waitForFunction(()=>window.__map.isSourceLoaded('climats')&&window.__map.queryRenderedFeatures({layers:['aoc-fill']}).length>0,null,{timeout:60000});
   if(visible)await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['aoc-outline']}).length>0);
   assert.equal((await p.locator('.maplibregl-ctrl-scale').textContent()).replaceAll('\u00a0',' '),scale);
   // Vector feature queries can return cached features below the layer minzoom.
   assert.equal(await p.evaluate(()=>window.__map.getZoom()>=window.__map.getStyle().layers.find(l=>l.id==='aoc-outline').minzoom),visible);
   assert.equal(await p.evaluate(()=>window.__map.getPaintProperty('aoc-outline','line-dasharray')),undefined);
   await p.screenshot({path:`.tmp/shots/burgundy-boundary-${width}-${zoom}.png`});
  }
  console.log('PASS Burgundy: overview without outlines, detail with solid outlines; fill preserved',width);
  await p.close();
 }
}finally{await browser.close();}

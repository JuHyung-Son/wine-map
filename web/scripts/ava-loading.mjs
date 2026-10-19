// AVA labels must update even when the index arrives after map initialization.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const browser=await launch();
try {
 for(const [lang,viewport] of [['ko',{width:1440,height:1000}],['en',{width:390,height:844}]]) {
  const page=await browser.newPage({viewport});
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try {
   await page.route('**/api/avas',async route=>{await gate;await route.continue()});
   await page.goto(base+'/?debug&lang='+lang);
   await page.waitForFunction(()=>window.__map?.getSource('ava-region-label')&&window.__map.isStyleLoaded());
   const anchors=()=>page.evaluate(()=>window.__map.getStyle().sources['ava-region-label'].data.features);
   assert.equal((await anchors()).length,0,'index response is still held');
   const camera=()=>page.evaluate(()=>{const m=window.__map;return [m.getCenter().toArray(),m.getZoom(),m.getBearing(),m.getPitch()]});
   const before=await camera();
   const response=page.waitForResponse(r=>r.url()===base+'/api/avas'&&r.status()===200);
   release();const index=await(await response).json();assert.ok(index.entries.length>0);
   await page.waitForFunction(n=>window.__map.getStyle().sources['ava-region-label'].data.features.length===n,index.entries.length);
   assert.deepEqual(await camera(),before,'loading labels must not reset the camera');
   assert.equal(new Set((await anchors()).map(f=>f.properties.id)).size,index.entries.length);
   const oak=index.entries.find(e=>e.name==='Oakville');assert.ok(oak);
   await page.evaluate(e=>window.__map.jumpTo({center:[(e.bbox[0]+e.bbox[2])/2,(e.bbox[1]+e.bbox[3])/2],zoom:11}),oak);
   await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['ava-label']}).some(f=>f.properties.id===id),oak.id);
   assert.equal(await page.locator('.region-seg [role=radio][aria-checked=true]').textContent(),lang==='ko'?'부르고뉴':'Burgundy');
   assert.deepEqual(errors,[]);
   console.log('PASS delayed AVA index updates unique labels without navigation or camera reset',lang);
  } finally {release();await page.close()}
 }
} finally {await browser.close()}

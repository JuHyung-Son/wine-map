import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
const base=process.argv[2]??'http://127.0.0.1:18093';
try {
 await page.goto(base+'/?debug&lang=ko');
 const index=await (await page.request.get(base+'/api/avas')).json();
 for(const [label,name] of [['오리건 · 윌래밋 밸리','McMinnville'],['나파 밸리','Oakville']]) {
  await page.getByRole('radio',{name:label,exact:true}).click();
  await page.waitForFunction(()=>window.__map?.getLayer('ava-label'));
  const e=index.entries.find(e=>e.name===name);
  assert.ok(e);
  const center=[(e.bbox[0]+e.bbox[2])/2,(e.bbox[1]+e.bbox[3])/2];
  for(const pitch of [0,60]) {
   if(pitch)await page.locator('.terrain-ctrl button').click();
   for(const zoom of [10.5,12,14,16]) {
    await page.evaluate(({center,zoom,pitch})=>window.__map.jumpTo({center,zoom,pitch,bearing:0}),{center,zoom,pitch});
    await page.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving());
    await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['ava-label']}).some(f=>f.properties.id===id),e.id);
    const labels=await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['ava-label','ava-parent-label']}).map(f=>f.properties.id));
    assert.equal(labels.length,new Set(labels).size, name+' zoom '+zoom+' pitch '+pitch);
   }
   await page.screenshot({path:'.tmp/shots/ava-label-'+name+'-'+pitch+'.png'});
   if(pitch)await page.locator('.terrain-ctrl button').click();
  }
 }
 console.log('PASS: one AVA label per ID at zooms 10.5/12/14/16, flat and terrain 3D, McMinnville and Oakville');
} finally {await browser.close();}

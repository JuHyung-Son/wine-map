import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
try {
 await page.goto(base+'/?debug&lang=ko');
 await page.waitForFunction(()=>window.__map?.getLayer('ava-label')&&window.__map.isStyleLoaded());
 const index=await(await page.request.get(base+'/api/avas')).json();
 for(const name of ['Oakville','Russian River Valley','McMinnville']) {
  const entry=index.entries.find(e=>e.name===name);assert.ok(entry,name);
  const center=[(entry.bbox[0]+entry.bbox[2])/2,(entry.bbox[1]+entry.bbox[3])/2];
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:11,pitch:0}),center);
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['ava-label']}).some(f=>f.properties.id===id),entry.id);
  const labels=await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['ava-label','ava-parent-label']}).map(f=>f.properties.id));
  assert.equal(labels.length,new Set(labels).size);
  assert.equal(await page.getByRole('radio',{name:'부르고뉴',exact:true}).getAttribute('aria-checked'),'true');
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['ava-fill']}).some(f=>f.properties.id===id),entry.id);
  assert.equal(await page.evaluate(()=>window.__map.getFilter('ava-outline')),undefined);
 }
 await page.screenshot({path:'.tmp/shots/ava-cross-region.png'});
 console.log('PASS: Burgundy navigation does not hide Napa/Sonoma/Willamette boundaries or unique labels');
} finally {await browser.close();}

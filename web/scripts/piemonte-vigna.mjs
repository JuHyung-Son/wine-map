// Local regression: no vineyard overlays/catalog, while DOCG/MGA and producers remain.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const out='.tmp/shots/piemonte-vineyard-removal';mkdirSync(out,{recursive:true});
const browser=await launch(),errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${base}/?lang=ko&debug`);await page.waitForFunction(()=>!!window.__map);
 for(const [region,center] of [['barolo',[7.94,44.61]],['barbaresco',[8.07,44.70]]]) {
  assert.equal((await page.request.get(base+'/api/us-vineyards/'+region)).status(),404);
  const res=await page.request.get(base+'/api/us-vineyards?bbox=7.7,44.4,8.3,44.9&zoom=16');assert.equal(res.status(),200);assert.deepEqual((await res.json()).features,[]);
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:14}),center);
  await page.waitForFunction(region=>window.__map.queryRenderedFeatures({layers:[region+'-boundary-outline']}).length>0,region);
  await page.waitForFunction(()=>window.__map.isSourceLoaded('us-vineyards'));
  assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill','vineyard-line','vineyard-dot','vineyard-label']}).length),0);
  assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-outline']}).length)>0);
  assert.doesNotMatch(await page.locator('body').innerText(),/Vigna 등록 필지|과거 지적 참고/);
  await page.screenshot({path:`${out}/${region}.png`});
 }
 assert.equal((await page.request.get(base+'/api/us-vineyard/named-it-barbaresco-vigna-borgese-neive')).status(),404);
 assert.deepEqual(errors,[]);console.log('PASS: Piemonte vineyard data removed; DOCG/MGA retained');
}finally{await browser.close();}

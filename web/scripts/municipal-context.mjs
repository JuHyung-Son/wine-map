// Context is navigable but never counted as certified municipal MGA geometry.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const fc=JSON.parse(readFileSync('web/public/data/piemonte-mga.geojson','utf8'));
const catalog=JSON.parse(readFileSync('content/origins.json','utf8'));
const unit=catalog.units.find(u=>u.name==='del comune di La Morra');assert.ok(unit.context_boundary);assert.equal(unit.boundary,null);
const label=fc.features.find(f=>f.properties.id===unit.id&&f.geometry.type==='Point');assert.ok(label);
mkdirSync('.tmp/shots/municipal-context',{recursive:true});const browser=await launch(),errors=[];
try {
 for(const [lang,width,height] of [['ko',1440,1000],['en',390,844]]) {
  const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/?lang=${lang}&debug`);await page.waitForFunction(()=>!!window.__map);
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:11.4}),label.geometry.coordinates);
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-label']}).some(f=>f.properties.id===id),unit.id);
  await page.mouse.click(width/2,height/2);await page.waitForFunction(name=>document.querySelector('.place h2')?.textContent===name,unit.name);
  assert.match(await page.locator('.place').innerText(),lang==='ko'?/MGA의 법정 경계 대신/:/not as a verified legal MGA boundary/);
  if(lang==='en')assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
  await page.screenshot({path:`.tmp/shots/municipal-context/${lang}-detail.png`});
  await page.locator('.place-close').click();await page.evaluate(()=>window.__map.setZoom(13));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-fill']}).length>0);
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-fill']}).every(f=>f.properties.meaning!=='municipal_production_context'));
  await page.reload();await page.waitForFunction(()=>!!window.__map);
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:11.4}),label.geometry.coordinates);
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-fill']}).some(f=>f.properties.id===id),unit.id);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: municipal context distinct from MGA, preselection label/click/detail, zoom hierarchy, reload, KO desktop/EN mobile');
}finally{await browser.close();}

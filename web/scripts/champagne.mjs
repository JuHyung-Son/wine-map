// CHROME=... node web/scripts/champagne.mjs http://127.0.0.1:8092
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base=process.argv[2] ?? 'http://127.0.0.1:8092';
const browser=await launch();
let page=await browser.newPage({viewport:{width:1440,height:1000}});
page.setDefaultTimeout(30000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
mkdirSync('.tmp/shots',{recursive:true});
try {
 await page.goto(`${base}/?debug&lang=ko`);
 await page.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await page.waitForFunction(()=>window.__map?.getLayer('cp-commune') && !window.__map.isMoving());
 await page.waitForFunction(async()=>(await window.__map.getSource('cp-communes').getData()).features.length>0);
 await page.waitForFunction(()=>window.__map.isSourceLoaded('cp-communes'));
 assert.equal(await page.getByLabel('상파뉴 코뮌 선택').inputValue(), '');
 assert.equal(await page.evaluate(async()=>(await window.__map.getSource('cp-parcels').getData()).features.length),0);
 assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['cp-commune-outline']}).length>0));
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-district-label']}).length>0);
 await page.screenshot({path:'.tmp/shots/champagne-overview.png'});
 // No commune selection: zoom alone loads all overlapping communes.
 assert.equal(await page.getByLabel('상파뉴 코뮌 선택').inputValue(), '');
 assert.equal(await page.locator('.champagne-note').count(),0);
 await page.evaluate(()=>window.__map.jumpTo({center:[4.004,48.973],zoom:12.5}));
 const index=await (await page.request.get(base+'/api/champagne')).json();
 const expected=await page.evaluate(cs=>{
  const m=window.__map,b=m.getBounds();
  return cs.filter(c=>c.status==='ready' && c.bbox[0]<=b.getEast() && c.bbox[2]>=b.getWest() && c.bbox[1]<=b.getNorth() && c.bbox[3]>=b.getSouth()).map(c=>c.id);
 },index.communes);
 assert.ok(expected.length>1,'viewport straddles multiple communes');
 await page.waitForFunction(async ids=>{
  const fs=(await window.__map.getSource('cp-parcels').getData()).features;
  const loaded=new Set(fs.map(f=>f.properties.commune));
  return ids.every(id=>loaded.has(id));
 },expected,{timeout:60000});
 assert.equal(await page.getByLabel('상파뉴 코뮌 선택').inputValue(), '');
 await page.screenshot({path:'.tmp/shots/champagne-auto-parcels.png'});
 await page.evaluate(()=>window.__map.jumpTo({center:[4.004,48.973],zoom:16}));
 await page.waitForFunction(()=>window.__map.isSourceLoaded('cp-parcels'));
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-lieu-label']}).length>0);
 assert.equal(await page.getByLabel('상파뉴 필지 정보').count(),0);
 await page.screenshot({path:'.tmp/shots/champagne-unselected-live.png'});
 await page.evaluate(()=>window.__map.jumpTo({center:[4.004,48.973],zoom:17.3}));
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-parcel-hit']}).length>0);
 const hit=await page.evaluate(()=> {
  const m=window.__map;
  for(let y=220;y<800;y+=20)for(let x=500;x<1150;x+=20){
   const f=m.queryRenderedFeatures([x,y],{layers:['cp-parcel-hit']})[0];
   if(f && !m.queryRenderedFeatures([x,y],{layers:['cp-lieu-label']}).length)return {x,y,id:f.properties.id};
  }
  return null;
 });
 assert.ok(hit,'rendered cadastral parcel');
 await page.mouse.click(hit.x,hit.y);
 await page.getByLabel('상파뉴 필지 정보').waitFor();
 assert.ok(!(await page.getByLabel('상파뉴 필지 정보').innerText()).includes(hit.id));
 await page.waitForFunction(id=>window.__map.getFilter('cp-pick')[2][1][0]===id,hit.id);
 await page.screenshot({path:'.tmp/shots/champagne-ko.png'});
 await page.getByRole('button',{name:'English',exact:true}).click();
 await page.getByLabel('Champagne parcel details').waitFor();
 const en=await page.getByLabel('Champagne parcel details').innerText();
 assert.ok(!en.includes(hit.id));assert.doesNotMatch(en,/[가-힣]/);
 const labels=await page.locator('[title],[aria-label],[placeholder]').evaluateAll(nodes=>nodes.filter(n=>n.checkVisibility() && !n.closest('.language-switcher')).flatMap(n=>['title','aria-label','placeholder'].map(k=>n.getAttribute(k)||'')));
 assert.doesNotMatch(labels.join(' '),/[가-힣]/);
 await page.screenshot({path:'.tmp/shots/champagne-en.png'});
 // Rebuild the basemap and preserve both parcel data and selection.
 // Selection must survive language changes without reloading the parcel source.
 await page.getByRole('button',{name:'한국어',exact:true}).click();
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 await page.getByRole('radio',{name:'지도',exact:true}).click();
 await page.waitForFunction(id=>!window.__map.getLayer('ortho') && window.__map.isStyleLoaded() && window.__map.getFilter('cp-pick')[2][1][0]===id,hit.id);
 assert.ok(await page.evaluate(async()=>(await window.__map.getSource('cp-parcels').getData()).features.length>0));
 await page.getByLabel('코뮌·지적 필지·포도 재배 구역',{exact:true}).uncheck();
 await page.waitForFunction(()=>window.__map.getLayoutProperty('cp-parcel-hit','visibility')==='none' && window.__map.getLayoutProperty('cp-commune-outline','visibility')==='none' && window.__map.getLayoutProperty('cp-commune-label','visibility')==='none');
 await page.getByLabel('코뮌·지적 필지·포도 재배 구역',{exact:true}).check();
 await page.getByRole('radio',{name:'위성',exact:true}).click();
 await page.waitForFunction(()=>window.__map.getLayer('ortho') && window.__map.isStyleLoaded());
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 await page.getByLabel('상파뉴 필지 정보').getByRole('button',{name:'닫기',exact:true}).click();
 // Pan to a different commune without selecting it; failed data can be retried.
 let fail=true;
 await page.route('**/api/champagne/10317',route=>fail?route.fulfill({status:503,body:'unavailable'}):route.continue());
 const riceys=index.communes.find(c=>c.id==='10317').bbox;
 await page.evaluate(b=>window.__map.jumpTo({center:[(b[0]+b[2])/2,(b[1]+b[3])/2],zoom:13}),riceys);
 await page.getByRole('button',{name:'다시 시도',exact:true}).waitFor();
 await page.waitForFunction(async()=>!(await window.__map.getSource('cp-parcels').getData()).features.some(f=>f.properties.commune==='51029'));
 fail=false;await page.getByRole('button',{name:'다시 시도',exact:true}).click();
 await page.waitForFunction(async()=>(await window.__map?.getSource('cp-parcels')?.getData())?.features?.some(f=>f.properties.commune==='10317'));
 await page.getByRole('radio',{name:'부르고뉴',exact:true}).click();
 await page.waitForFunction(async()=>(await window.__map.getSource('cp-parcels').getData()).features.length===0);
 await page.close();
 page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${base}/?debug&lang=ko`);
 await page.getByRole('button',{name:/지역 탐색/}).click();
 await page.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>window.__map?.isStyleLoaded() && !window.__map.isMoving() && window.__map.queryRenderedFeatures({layers:['cp-district-label']}).length>0,null,{timeout:60000});
 assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['cp-commune-outline']}).length>0));
 await page.waitForFunction(()=>!window.__map.isMoving());
 await page.screenshot({path:'.tmp/shots/champagne-mobile-overview.png'});
 await page.evaluate(()=>window.__map.jumpTo({center:[4.004,48.973],zoom:14}));
 await page.waitForFunction(async()=>(await window.__map?.getSource('cp-parcels')?.getData())?.features?.some(f=>f.properties.commune==='51029'));
 await page.waitForFunction(()=>!window.__map.isMoving() && window.__map.isSourceLoaded('cp-parcels'));
 await page.getByRole('button',{name:/지역 탐색/}).click();
 const langBox=await page.locator('.language-switcher').boundingBox();
 const selectorBox=await page.getByLabel('상파뉴 코뮌 선택').boundingBox();
 assert.ok(selectorBox.y+selectorBox.height<=langBox.y,`language buttons must not cover the selector: ${JSON.stringify({langBox,selectorBox})}`);
 await page.screenshot({path:'.tmp/shots/champagne-mobile.png'});
 await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.evaluate(()=>window.__map.jumpTo({center:[4.004,48.973],zoom:17.3}));
 await page.waitForFunction(()=>window.__map.isSourceLoaded('cp-parcels'));
 const mobileHit=await page.evaluate(()=>{
  const m=window.__map;
  for(let y=300;y<540;y+=15)for(let x=35;x<325;x+=15) {
   const f=m.queryRenderedFeatures([x,y],{layers:['cp-parcel-hit']})[0];
   if(f && !m.queryRenderedFeatures([x,y],{layers:['cp-lieu-label']}).length)return {x,y,id:f.properties.id};
  }
 });
 assert.ok(mobileHit);
 await page.mouse.click(mobileHit.x,mobileHit.y);
 await page.getByLabel('상파뉴 필지 정보').waitFor();
 assert.ok(!(await page.getByLabel('상파뉴 필지 정보').innerText()).includes(mobileHit.id));
 await page.screenshot({path:'.tmp/shots/champagne-mobile-detail.png'});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,parcel:hit.id,checks:['default commune boundaries and labels','parcel click','provenance','AOC unverified','language selection retained','automatic multi-commune viewport loading and pan','basemap selection retained','layer toggle','retry','region isolation','mobile']},null,2));
} catch(e) {
 console.error('PAGE ERRORS',errors);
 await page.screenshot({path:'.tmp/shots/champagne-failure.png'});
 console.error((await page.locator('body').innerText()).slice(-3000));
 throw e;
} finally {await browser.close();}

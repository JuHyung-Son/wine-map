import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18094';
const catalog=JSON.parse(readFileSync(new URL('../../content/us-vineyards.json',import.meta.url)));
const geography=JSON.parse(readFileSync(new URL('../../content/us-vineyard-geography.geojson',import.meta.url)));
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 // Inspect the complete catalog, not only the two reported examples.
 for(const entry of catalog){
  const response=await p.request.get(base+'/api/us-vineyard/'+entry.id);
  assert.equal(response.status(),200,entry.id);
  const detail=await response.json();
  assert.equal(detail.name,entry.name);
  assert.equal(!!detail.bbox,!!entry.geometry_ids?.length,entry.id);
  const registered=geography.features.find(f=>entry.geometry_ids?.includes(f.properties.id)&&['map-registration','google-maps','area-estimate'].includes(f.properties.location_method));
  if(registered){assert.equal(detail.location_method,registered.properties.location_method);assert.equal(detail.location_kind,'point');assert.equal(detail.uncertainty_m,Math.max(...geography.features.filter(f=>entry.geometry_ids.includes(f.properties.id)).map(f=>f.properties.uncertainty_m??0)));}
 }
 for(const region of ['napa','sonoma','willamette']){
  const response=await p.request.get(base+'/api/us-vineyards/'+region);assert.equal(response.status(),200);
  const fc=await response.json();
  for(const f of geography.features.filter(f=>f.properties.region===region)){
   const found=fc.features.find(g=>g.properties.id===f.properties.id && g.geometry.type===f.geometry.type);
   assert.ok(found,'served geometry: '+f.properties.id);
   assert.deepEqual(found.geometry,f.geometry,'no guessed/replaced geometry');
   assert.ok(found.properties.catalog_id,'canonical map click: '+f.properties.id);
  }
 }
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'});
 await search.fill('Hirsch');await p.getByRole('option',{name:/^Hirsch Vineyard 포도밭/}).click();
 const panel=p.getByLabel('포도밭 구역 정보');
 await panel.getByRole('heading',{name:'Hirsch Vineyard',exact:true}).waitFor();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id==='named-hirsch-vineyard'));
 assert.ok((await panel.innerText()).includes('점은 식재 범위나 밭의 경계를 뜻하지 않습니다'));
 const center=await p.evaluate(()=>window.__map.getCenter().toArray());
 assert.ok(Math.abs(center[0]+123.2499793)<.02 && Math.abs(center[1]-38.5696316)<.02,'Hirsch vineyard, not Healdsburg tasting room');
 const hit=await p.evaluate(()=>{const m=window.__map,q=m.project([-123.2499793,38.5696316]);return{x:q.x,y:q.y};});
 await p.getByRole('button',{name:'닫기',exact:true}).first().click();
 await p.mouse.click(hit.x,hit.y);await panel.getByRole('heading',{name:'Hirsch Vineyard',exact:true}).waitFor();
 await p.screenshot({path:'.tmp/shots/us-vineyard-hirsch.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();
 assert.doesNotMatch(await p.getByLabel('Vineyard area details').innerText(),/[가-힣]/);
 await p.getByRole('button',{name:'한국어',exact:true}).click();
 await search.fill('Beckstoffer To Kalon');
 await p.getByRole('option',{name:/^Beckstoffer To Kalon 포도밭/}).click();
 await panel.getByRole('heading',{name:'Beckstoffer To Kalon',exact:true}).waitFor();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-label']}).some(f=>f.properties.catalog_id==='named-beckstoffer-to-kalon'));
 assert.ok((await panel.innerText()).includes('참고용이며 공식 측량·소유 경계가 아닙니다'));
 const block=geography.features.find(f=>f.properties.id.startsWith('bcellars-') && f.properties.name==='Beckstoffer To Kalon Vineyard');
 assert.ok(block);
 const blockHit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y};},block.properties.center);
 await p.getByRole('button',{name:'닫기',exact:true}).first().click();
 await p.mouse.click(blockHit.x,blockHit.y);
 await panel.getByRole('heading',{name:'Beckstoffer To Kalon',exact:true}).waitFor();
 assert.ok((await panel.innerText()).includes('Beckstoffer Vineyards'),'polygon opens the official vineyard, not anonymous county detail');
 await p.screenshot({path:'.tmp/shots/us-vineyard-to-kalon.png'});
 await p.setViewportSize({width:390,height:844});
 await search.fill('Hirsch');await p.getByRole('option',{name:/^Hirsch Vineyard 포도밭/}).click();
 await panel.getByRole('heading',{name:'Hirsch Vineyard',exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/us-vineyard-mobile.png'});
 await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 assert.deepEqual(errors,[]);
 console.log(`PASS: complete catalog ${catalog.length} entries checked; ${catalog.filter(e=>e.geometry_ids?.length).length} located, ${catalog.filter(e=>!e.geometry_ids?.length).length} remain unlocated; publisher geography, canonical clicks, KO/EN, mobile, reload`);
}finally{await browser.close();}

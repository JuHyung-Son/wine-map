import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const report=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-registration-2026-10-20.json',import.meta.url)));
for(const row of report.vineyards){
 const r=await fetch(base+'/api/us-vineyard/'+row.id);assert.equal(r.status,200,row.id);const detail=await r.json();
 assert.equal(detail.name,row.name);assert.equal(detail.location_kind,'point');assert.equal(detail.location_method,row.location_method??'map-registration');assert.equal(detail.uncertainty_m,row.uncertainty_m);
 const dy=row.uncertainty_m/111320,dx=dy/Math.cos(row.lonlat[1]*Math.PI/180);
 const expected=[row.lonlat[0]-dx,row.lonlat[1]-dy,row.lonlat[0]+dx,row.lonlat[1]+dy];
 assert.ok(detail.bbox.every((n,i)=>Math.abs(n-expected[i])<1e-8),'camera extent must include indicative uncertainty: '+row.id);
 assert.ok(detail.geometry_sources.includes(row.source_url));
}
const jessie=report.vineyards.find(r=>r.id==='named-jessie-vineyard');assert.ok(jessie);
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'});
 await search.fill('Jessie');await p.getByRole('option',{name:/^Jessie Vineyard 포도밭/}).click();
 const panel=p.getByLabel('포도밭 구역 정보');await panel.getByRole('heading',{name:'Jessie Vineyard',exact:true}).waitFor();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id==='named-jessie-vineyard'));
 assert.match(await panel.innerText(),/GPS 실측점이 아니며/);assert.match(await panel.innerText(),/±100 m/);assert.doesNotMatch(await panel.innerText(),/아직 확인하지 못했습니다/);
 assert.ok(await panel.getByRole('link',{name:'위치·경계 출처',exact:true}).count());
 assert.match(await p.evaluate(()=>JSON.stringify(window.__map.getLayoutProperty('vineyard-label','text-field'))),/≈ /);
 const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y}},jessie.lonlat);
 await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);
 await panel.getByRole('heading',{name:'Jessie Vineyard',exact:true}).waitFor();
 await p.screenshot({path:'.tmp/shots/registered-jessie.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();
 assert.match(await p.getByLabel('Vineyard area details').innerText(),/Not a surveyed GPS point/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/registered-jessie-mobile.png'});
 await p.setViewportSize({width:1440,height:1000});
 await p.getByRole('button',{name:'한국어',exact:true}).click();
 for(const id of ['named-drake-estate-vineyard','named-charles-heintz-vineyard','named-amber-ridge-vineyard','named-powder-house','named-quicksilver-vineyard','named-branding-iron-vineyard','named-element-28','named-kistler-vineyard','named-jackass-hill']){
  const row=report.vineyards.find(v=>v.id===id);assert.ok(row,id);
  await search.fill(row.name);
  const option=p.getByRole('option',{name:new RegExp('^'+row.name+' 포도밭')});
  await option.waitFor();assert.equal(await p.locator('.label-card').count(),0,'exact names must not be misinterpreted as labels');
  await option.click();
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  assert.match(await panel.innerText(),new RegExp('±'+row.uncertainty_m+' m'));
  await p.waitForFunction(id=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id===id),id);
  if(['named-amber-ridge-vineyard','named-powder-house','named-quicksilver-vineyard','named-branding-iron-vineyard','named-element-28','named-kistler-vineyard'].includes(id)){
   assert.match(await panel.innerText(),/GPS 실측점이 아니며/);
   assert.equal(await panel.getByRole('link',{name:'위치·경계 출처',exact:true}).getAttribute('href'),row.source_url);
   const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y}},row.lonlat);
   await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);
   await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
   await p.screenshot({path:'.tmp/shots/registered-'+id+'.png'});
  }
 }
 assert.ok(await p.evaluate(()=>window.__map.getZoom()<15),'2000m estimate must not zoom as a precise parcel');
 await p.waitForFunction(()=>window.__map.areTilesLoaded()&&window.__map.queryRenderedFeatures({layers:['vineyard-label']}).some(f=>f.properties.catalog_id==='named-jackass-hill'),null,{timeout:60000});
 await p.screenshot({path:'.tmp/shots/registered-jackass-hill.png'});
 for(const id of ['named-mccrone-vineyard','named-hirschy-vineyard','named-savoya-vineyard']){
  const row=report.vineyards.find(v=>v.id===id);assert.equal(row.uncertainty_m,100,id);
  await search.fill(row.name);await p.getByRole('option',{name:new RegExp('^'+row.name+' 포도밭')}).click();
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  assert.match(await panel.innerText(),/±100 m/);
  await p.waitForFunction(id=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id===id),id);
  const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y}},row.lonlat);
  await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  await p.waitForFunction(()=>window.__map.areTilesLoaded(),null,{timeout:60000});
  await p.screenshot({path:'.tmp/shots/registered-refined-'+id+'.png'});
 }
 assert.deepEqual(errors,[]);
 console.log(`PASS: ${report.vineyards.length} registered point APIs and uncertainty; Jessie map click, estimate notice, source, KO/EN and mobile; full-name Drake/Heintz/Jackass search and rendered points; new Amber Ridge/Powder House and four outsourced-review sources and canonical clicks; refined McCrone/Hirschy/Savoya map clicks`);
}finally{await browser.close();}

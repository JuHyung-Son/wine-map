import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18101';
const report=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-area-estimates-2026-10-20.json',import.meta.url)));
const expectedBounds=point=>{const [x,y]=point.lonlat,dy=point.uncertainty_m/111320,dx=dy/Math.cos(y*Math.PI/180);return[x-dx,y-dy,x+dx,y+dy]};
for(const row of report.vineyards){
 const response=await fetch(base+'/api/us-vineyard/'+row.id);assert.equal(response.status,200,row.id);
 const d=await response.json();assert.equal(d.location_method,'area-estimate');assert.equal(d.area_estimates.length,row.locations.length);
 row.locations.forEach((p,i)=>{assert.equal(d.area_estimates[i].uncertainty_m,p.uncertainty_m);assert.ok(d.area_estimates[i].bbox.every((n,j)=>Math.abs(n-expectedBounds(p)[j])<1e-9));assert.ok(d.geometry_sources.includes(p.source_url));});
 const boxes=row.locations.map(expectedBounds),expected=[Math.min(...boxes.map(b=>b[0])),Math.min(...boxes.map(b=>b[1])),Math.max(...boxes.map(b=>b[2])),Math.max(...boxes.map(b=>b[3]))];
 assert.ok(d.bbox.every((n,i)=>Math.abs(n-expected[i])<1e-9));
}
const low=await(await fetch(base+'/api/us-vineyards?bbox=-123.3,38,-122,39&area_estimates=1')).json();assert.equal(low.features.length,23);assert.ok(low.features.every(f=>f.geometry.type==='Point'&&f.properties.location_method==='area-estimate'));
const missing=await(await fetch(base+'/api/us-vineyard/named-silver-belt-vineyard')).json();assert.equal(missing.bbox,undefined);
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}),panel=p.getByLabel('포도밭 구역 정보');
 for(const row of report.vineyards){
  console.log('check',row.id);
  await search.fill(row.name);await p.getByRole('option',{name:new RegExp('^'+row.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' 포도밭')}).click();
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  assert.match(await panel.innerText(),/위치 미확인·지역 추정/);assert.match(await panel.innerText(),/실제 밭 안에 있다는 뜻이 아닙니다/);
  assert.doesNotMatch(await panel.innerText(),/공식 지도와 공공 지리 자료를 대조한 추정 대표점|출처 지도에서 확인한 밭의 경계/);
  await p.waitForFunction(id=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id===id),row.id);
  assert.ok((await panel.getByRole('link',{name:'위치·경계 출처',exact:true}).all()).length);
  if(row.id==='named-hawk-s-cradle'||row.id==='named-dutton-ranch'){
   const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y}},row.locations[0].lonlat);
   await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
   await p.waitForFunction(id=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-label']}).some(f=>f.properties.catalog_id===id),row.id);
   if(row.id==='named-hawk-s-cradle')assert.ok(await p.evaluate(()=>window.__map.getZoom()<12),'9.75km range must not be zoomed as a precise field');
   await p.screenshot({path:'.tmp/shots/area-'+row.id+'.png'});
  }
 }
 await search.fill('Park Avenue');await p.getByRole('option',{name:/^Park Avenue 포도밭/}).click();await panel.getByRole('heading',{name:'Park Avenue',exact:true}).waitFor();
 for(const [i,name] of ['Chardonnay · 1000 m','Pinot Noir · 4900 m'].entries()){
  await panel.getByRole('button',{name,exact:true}).click();await p.waitForFunction(()=>!window.__map.isMoving()&&window.__map.isStyleLoaded());
  const point=report.vineyards.find(r=>r.id==='named-park-avenue').locations[i];
  await p.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.id===id),point.geometry_id);
 }
 await p.getByRole('button',{name:'English',exact:true}).click();const en=p.getByLabel('Vineyard area details');assert.match(await en.innerText(),/Location unverified: candidate-area estimate/);assert.doesNotMatch(await en.innerText(),/[가-힣]/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:'.tmp/shots/area-park-mobile.png'});
 await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
 assert.deepEqual(errors,[]);
 console.log('PASS:22 candidate vineyard APIs/23 points,individual and combined radii,area-only viewport,all searches/rendered points,Hawk/Shop Block direct clicks,Park two sub-site zooms,KO/EN,mobile,reload;Silver Belt remains unlocated');
}finally{await browser.close();}

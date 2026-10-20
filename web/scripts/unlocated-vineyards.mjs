// Regress the original unlocated cohort, not refinement of already located estimates.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const audit=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-unlocated-66-2026-10-20.json',import.meta.url)));
const gps=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-official-points-2026-10-20.json',import.meta.url))).vineyards;
assert.equal(audit.entries.length,66);
const resolved=audit.entries.filter(e=>e.status==='located');
assert.equal(resolved.length,audit.newly_located);
for(const row of audit.entries){
 const r=await fetch(base+'/api/us-vineyard/'+row.id);assert.equal(r.status,200,row.id);const d=await r.json();
 assert.equal(!!d.bbox,row.status==='located',row.id);
 if(row.uncertainty_m){assert.equal(d.uncertainty_m,row.uncertainty_m);assert.equal(d.location_method,row.method);}
 if(row.status==='located')assert.ok([...d.geometry_sources,...(d.additional_sources??[])].includes(row.evidence),row.id);
}
for(const row of gps){
 const d=await(await fetch(base+'/api/us-vineyard/'+row.id)).json();
 assert.deepEqual(d.bbox,[...row.lonlat,...row.lonlat]);assert.equal(d.location_method,undefined);assert.equal(d.uncertainty_m,undefined);
}
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}),panel=p.getByLabel('포도밭 구역 정보');
 for(const row of resolved){
  console.log('check',row.id);
  await search.fill(row.name);await p.getByRole('option',{name:new RegExp('^'+row.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' 포도밭')}).click();
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  assert.doesNotMatch(await panel.innerText(),/아직 확인하지 못했습니다/);
  if(row.uncertainty_m)assert.ok((await panel.innerText()).includes('±'+row.uncertainty_m+' m'));
  const layer=row.method==='county-identity-link'?'vineyard-line':'vineyard-dot';
  const mapID=row.map_catalog_id??row.id;
  await p.waitForFunction(({id,layer})=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:[layer]}).some(f=>f.properties.catalog_id===id),{id:mapID,layer});
  if(layer==='vineyard-dot' && row.method!=='area-estimate'){
   const hit=await p.evaluate(id=>{const m=window.__map;const f=m.queryRenderedFeatures({layers:['vineyard-dot']}).find(f=>f.properties.catalog_id===id);const q=m.project(f.geometry.coordinates);return{x:q.x,y:q.y}},mapID);
   await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);
   await panel.getByRole('heading',{name:row.map_name??row.name,exact:true}).waitFor();
  }
 }
 await p.screenshot({path:'.tmp/shots/unlocated-new-vineyard.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();
 const en=p.getByLabel('Vineyard area details');assert.doesNotMatch(await en.innerText(),/[가-힣]/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/unlocated-new-vineyard-mobile.png'});
 await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());assert.deepEqual(errors,[]);
 console.log(`PASS: original 66 cohort APIs (${resolved.length} newly located, ${audit.remaining_unlocated} unresolved); all new searches and rendered geography; point clicks, owner GPS, KO/EN, mobile, reload`);
}finally{await browser.close();}

// Google place markers are third-party vineyard locations, not winery/GPS surveys.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const rows=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-registration-2026-10-20.json',import.meta.url))).vineyards.filter(v=>v.source==='google-maps');
const catalog=JSON.parse(readFileSync(new URL('../../content/us-vineyards.json',import.meta.url)));
for(const id of ['named-mccrea-vineyard','named-bodega-thieriot-vineyard'])assert.ok(rows.some(r=>r.id===id));
const recheck=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-google-recheck-2026-10-20.json',import.meta.url)));
const corrected=recheck.entries.filter(e=>e.status==='corrected-google-place');
assert.equal(rows.length,2+corrected.length);
for(const entry of corrected)assert.deepEqual(rows.find(r=>r.id===entry.id),entry.after);
for(const row of rows){
 const d=await(await fetch(base+'/api/us-vineyard/'+row.id)).json();
 assert.equal(d.location_method,'google-maps');assert.equal(d.uncertainty_m,row.uncertainty_m);
 const fc=await(await fetch(base+'/api/us-vineyards/'+catalog.find(e=>e.id===row.id).region)).json();
 const f=fc.features.find(f=>f.properties.catalog_id===row.id);assert.ok(f,row.id);
 assert.equal(f.properties.source,'google-maps');assert.equal(f.properties.approx,true);
 assert.deepEqual(f.geometry,{type:'Point',coordinates:row.lonlat});
 const coordinate=row.source_url.match(/!3d([\d.-]+)!4d([\d.-]+)/);assert.ok(coordinate);
 assert.deepEqual(row.lonlat,[Number(coordinate[2]),Number(coordinate[1])],'place coordinate, not viewport center');
}
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}),panel=p.getByLabel('포도밭 구역 정보');
 for(const row of rows){
  await search.fill(row.name);await p.getByRole('option',{name:new RegExp('^'+row.name+' 포도밭')}).click();
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
  assert.match(await panel.innerText(),/Google Maps의 밭 장소 표식/);assert.match(await panel.innerText(),new RegExp('±'+row.uncertainty_m+' m'));
  assert.doesNotMatch(await panel.innerText(),/공식 지도와 공공/);
  // Retained OSM references still require attribution; Google alone never adds ODbL.
  const hasOSM=catalog.find(e=>e.id===row.id).additional_sources?.some(u=>u.startsWith('https://www.openstreetmap.org/'))??false;
  assert.equal((await panel.innerText()).includes('ODbL 1.0'),hasOSM);
  assert.equal(await panel.getByRole('link',{name:'Google Maps',exact:true}).getAttribute('href'),row.source_url);
  await p.waitForFunction(id=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-dot']}).some(f=>f.properties.catalog_id===id),row.id);
  const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y}},row.lonlat);
  await panel.getByRole('button',{name:'닫기',exact:true}).click();await p.mouse.click(hit.x,hit.y);
  await panel.getByRole('heading',{name:row.name,exact:true}).waitFor();
 }
 assert.match(await p.evaluate(()=>JSON.stringify(window.__map.getLayoutProperty('vineyard-label','text-field'))),/google-maps/);
 await p.screenshot({path:'.tmp/shots/google-vineyard.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();
 const en=p.getByLabel('Vineyard area details');assert.match(await en.innerText(),/Google Maps place marker/);assert.doesNotMatch(await en.innerText(),/[가-힣]/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/google-vineyard-mobile.png'});
 await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());assert.deepEqual(errors,[]);
 console.log(`PASS: ${rows.length} Google vineyard place points; place not viewport coordinates; explicit third-party attribution/estimate; canonical map clicks; KO/EN, mobile, reload`);
}finally{await browser.close();}

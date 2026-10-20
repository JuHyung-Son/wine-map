import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const report=JSON.parse(readFileSync(new URL('../../docs/us-vineyard-county-links-2026-10-20.json',import.meta.url)));
const fc=await (await fetch(base+'/api/us-vineyards/napa')).json();
for(const row of report.vineyards){
 const response=await fetch(base+'/api/us-vineyard/'+row.id);assert.equal(response.status,200,row.id);const detail=await response.json();
 assert.equal(detail.name,row.name);assert.equal(detail.location_kind,'boundary');assert.ok(detail.bbox);
 for(const id of row.geometry_ids){const polygon=fc.features.find(f=>f.properties.id===id&&f.geometry.type!=='Point');assert.ok(polygon,id);assert.equal(polygon.properties.catalog_id,row.id);}
 assert.ok(detail.geometry_sources.some(url=>url.startsWith('https://gis.napacounty.gov/')));
}
const thorevilos=await (await fetch(base+'/api/us-vineyard/named-thorevilos')).json();
assert.deepEqual(thorevilos.geometry_ids,['registered-thorevilos'],'current former-Arns site, not historic Ecotone geography');
const currentThorevilos=fc.features.find(f=>f.properties.id==='registered-thorevilos');
assert.deepEqual(currentThorevilos.geometry.coordinates,[-122.45366,38.5334927]);
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 await p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}).fill('Kronos');
 await p.getByRole('option',{name:/^Kronos Vineyard 포도밭/}).click();
 const panel=p.getByLabel('포도밭 구역 정보');await panel.getByRole('heading',{name:'Kronos Vineyard',exact:true}).waitFor();
 assert.match(await panel.innerText(),/해당 밭 전체·실제 식재 범위·지적 필지·소유 경계와 다를 수/);
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['vineyard-line']}).some(f=>f.properties.catalog_id==='named-kronos-vineyard'));
 await p.screenshot({path:'.tmp/shots/county-kronos.png'});
 await p.getByRole('button',{name:'English',exact:true}).click();assert.match(await p.getByLabel('Vineyard area details').innerText(),/ownership/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/county-kronos-mobile.png'});assert.deepEqual(errors,[]);
 console.log(`PASS: ${report.vineyards.length} county identities, polygon/canonical joins, historic-name rejection; KO/EN limitation and mobile`);
}finally{await browser.close();}

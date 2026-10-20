import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18094';
const catalog=JSON.parse(readFileSync(new URL('../../content/producers.json',import.meta.url)));
const us=catalog.filter(p=>['napa','sonoma','willamette'].includes(p.region));
const get=async path=>{const r=await fetch(base+path);assert.equal(r.status,200,path);return r.json();};
const list=await get('/api/producers');assert.equal(list.length,catalog.length);
for(let i=0;i<us.length;i+=12)await Promise.all(us.slice(i,i+12).map(async expected=>{
 const brief=list.find(p=>p.id===expected.id);assert.ok(brief,expected.id);
 assert.equal(brief.wines,expected.wines.length,expected.id);assert.deepEqual(brief.lonlat,expected.lonlat,expected.id);
 const p=await get('/api/producer/'+expected.id);assert.equal(p.wines.length,expected.wines.length,expected.id);
 if(expected.lonlat){assert.equal(brief.coord_src,expected.coord_src);assert.equal(brief.coord_evidence,expected.coord_evidence);assert.equal(p.coord_evidence,expected.coord_evidence);}
 const wines=new Map(p.wines.map(w=>[w.id,w]));
 for(const w of expected.wines){const served=wines.get(w.id);assert.ok(served,w.id);assert.equal(served.name,w.name);assert.equal(served.colour,w.colour);if(w.source_url)assert.equal(served.source_url,w.source_url);if(w.appellation)assert.equal(served.appellation?.ref,w.appellation);for(const v of w.vineyards??[])assert.ok(served.vineyards.some(p=>p.ref===v),w.id);}
}));
const bc=us.find(p=>p.id==='us-b-cellars');assert.ok(bc?.lonlat);assert.ok(bc.wines.length>20);
const hirsch=us.find(p=>p.id==='us-hirsch-vineyards');assert.equal(hirsch.wines.length,11);
const browser=await launch(),p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto(base+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 // The producer source is global: an unrelated selected region must not hide it.
 await p.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await p.getByRole('button',{name:'레이어',exact:true}).click();
 const toggle=p.getByRole('checkbox',{name:/^생산자 위치/});assert.equal(await toggle.isEnabled(),true);await toggle.check();
 await p.getByRole('button',{name:'레이어',exact:true}).click();
 await p.evaluate(c=>window.__map.jumpTo({center:c,zoom:14}),bc.lonlat);
 // The global-source assertion concerns rendered markers, not France-only basemap tiles.
 await p.waitForFunction(()=>window.__map.isSourceLoaded('domaines')&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures({layers:['domaine-dot']}).some(f=>f.properties.id==='us-b-cellars'));
 assert.equal(await p.getByRole('radio',{name:'상파뉴',exact:true}).getAttribute('aria-checked'),'true');
 const hit=await p.evaluate(c=>{const q=window.__map.project(c);return{x:q.x,y:q.y};},bc.lonlat);
 const canvas=await p.locator('.maplibregl-canvas').boundingBox();assert.ok(canvas);await p.mouse.click(canvas.x+hit.x,canvas.y+hit.y);
 await p.getByRole('heading',{name:bc.name,exact:true}).waitFor();
 await p.waitForFunction(()=>window.__map.isStyleLoaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving());
 const panel=p.getByLabel('와이너리 정보');
 assert.match(await panel.innerText(),/나파 카운티의 와이너리 등록 위치/);assert.doesNotMatch(await panel.innerText(),/BAN으로/);
 assert.equal(await panel.getByRole('link',{name:'좌표 출처',exact:true}).getAttribute('href'),bc.coord_evidence);
 await p.screenshot({path:'.tmp/shots/us-producer-bcellars.png'});
 await panel.getByRole('button').filter({hasText:/^Sauvignon Blanc$/}).click();
 await p.getByLabel('뀌베 정보').getByRole('heading',{name:'Sauvignon Blanc',exact:true}).waitFor();
 await p.getByLabel('뀌베 정보').getByRole('button',{name:bc.name,exact:true}).click();
 await p.getByRole('heading',{name:bc.name,exact:true}).waitFor();
 const search=p.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'});
 await search.fill('Hirsch Vineyards');await p.getByRole('option').filter({hasText:/^Hirsch Vineyards/}).click();
 await p.getByRole('heading',{name:'Hirsch Vineyards',exact:true}).waitFor();
 assert.equal(await p.getByLabel('와이너리 정보').locator('.cuvees li').count(),hirsch.wines.length);
 await p.getByLabel('와이너리 정보').getByRole('button').filter({hasText:/^San Andreas Fault Pinot Noir$/}).click();
 await p.getByLabel('뀌베 정보').getByRole('heading',{name:'San Andreas Fault Pinot Noir',exact:true}).waitFor();
 await p.getByRole('button',{name:'English',exact:true}).click();
 assert.doesNotMatch(await p.locator('.place').innerText(),/[가-힣]/);
 await p.setViewportSize({width:390,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await p.screenshot({path:'.tmp/shots/us-producer-details-mobile.png'});
 await p.setViewportSize({width:1440,height:1000});
 await p.getByRole('button',{name:'Layers',exact:true}).click();
 const enToggle=p.getByRole('checkbox',{name:/^Producer location/});assert.equal(await enToggle.isChecked(),true);await enToggle.uncheck();
 await p.getByRole('button',{name:'Layers',exact:true}).click();await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());
 assert.equal(await p.evaluate(()=>window.__map.getLayoutProperty('domaine-dot','visibility')),'none');
 assert.deepEqual(errors,[]);
 console.log(`PASS: all ${us.length} US producer APIs, ${us.reduce((n,p)=>n+p.wines.length,0)} wines, ${us.filter(p=>p.lonlat).length} locations and provenance; global markers, direct click, producer/wine round trip, Hirsch portfolio, KO/EN, mobile and saved layer preference`);
}finally{await browser.close();}

import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/priorat-classification',{recursive:true});
const browser=await launch();
try{
 for(const width of [1440,390])for(const lang of ['ko','en']){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error'&&/priorat|layer|source/i.test(m.text()))errors.push(m.text());});
  const data=await(await p.request.get(base+'/api/priorat')).json();
  assert.equal(data.entries.length,488);
  assert.deepEqual([1,2,3,4,5].map(l=>data.entries.filter(e=>e.level===l).length),[1,12,469,3,3]);
  assert.equal(data.boundaries.features.filter(f=>f.properties.kind==='classified').length,88);
  assert.equal(data.boundaries.features.filter(f=>f.geometry.type==='MultiLineString').length,20);
  for(const e of data.entries.filter(e=>e.kind==='classified')){const response=await p.request.get(base+'/api/wines?place=priorat:'+e.id);const wines=await response.json();assert.ok(JSON.stringify(wines).includes(e.id));}
  for(const r of data.rasters)assert.equal((await p.request.get(base+r.url)).status(),200);
  await p.goto(`${base}/?debug&lang=${lang}&view=0.8,41.22,12,0,0`);
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-classified-fill'));
  await p.evaluate(()=>window.__map.jumpTo({center:[.79,41.195],zoom:13,pitch:0}));
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['priorat-classified-label']}).length>0);
  const hit=await p.evaluate(bbox=>{
   const m=window.__map,w=m.getCanvas().clientWidth,h=m.getCanvas().clientHeight;
   const a=m.project([bbox[0],bbox[3]]),b=m.project([bbox[2],bbox[1]]);
   for(let y=Math.max(180,Math.floor(a.y));y<Math.min(h-90,b.y);y+=2)for(let x=Math.max(15,Math.floor(a.x));x<Math.min(w-65,b.x);x+=2){
    if(document.elementFromPoint(x,y)===m.getCanvas()&&m.queryRenderedFeatures([x,y],{layers:['priorat-classified-fill']}).some(f=>f.properties.id==='priorat-classified-clos-mogador')&&!m.queryRenderedFeatures([x,y],{layers:['domaine-dot']}).length)return {x,y};
   }
   throw Error('No unobscured classified parcel hit');
  },data.entries.find(e=>e.id==='priorat-classified-clos-mogador').bbox);
  await p.mouse.click(hit.x,hit.y);
  await p.locator('.place h2').filter({hasText:'Clos Mogador'}).first().waitFor();
  await p.locator('.place').getByText(lang==='ko'?'2022년 공식 명부':'Official register · 2022',{exact:true}).waitFor();
  await p.locator('.place').getByText('52 / 54',{exact:true}).waitFor();
  await p.locator('.place .cuvees button').filter({hasText:'Clos Mogador'}).first().waitFor();
  await p.waitForFunction(()=>window.__map.loaded()&&window.__map.areTilesLoaded(),null,{timeout:60000});
  await p.screenshot({path:`.tmp/shots/priorat-classification/${width}-${lang}.png`});
  await p.goto(`${base}/?debug&lang=${lang}&kind=priorat&id=priorat-classified-clos-mogador&view=0.8,41.22,12,0,0`);
  await p.locator('.place').getByText('52 / 54',{exact:true}).waitFor();
  await p.reload();await p.locator('.place').getByText('52 / 54',{exact:true}).waitFor();
  await p.getByRole('button',{name:lang==='ko'?'원산지 5단계':'Five origin levels',exact:true}).click();
  await p.locator('.place h2').filter({hasText:'DOQ Priorat'}).waitFor();
  assert.equal(await p.locator('.place ol li').count(),5);
  await p.locator('.place').getByText('1903 Coma de Cases · 2023',{exact:false}).waitFor();
  await p.locator('.place').getByText(/Les Aubaguetes/).waitFor();
  await p.locator('.place .cuvees button').filter({hasText:'Coma Blanca'}).click();
  await p.locator('.place').getByText('5 / 5',{exact:true}).waitFor();
  await p.locator('.place .cuvees button').filter({hasText:'Coma Blanca'}).click();
  await p.locator('.place h2').filter({hasText:'Coma Blanca'}).waitFor();
  await p.locator('.place .note').filter({hasText:/2022-06-01/}).waitFor();
  await p.locator('.place-close').click();
  await p.locator('input[type=search]').fill('Clos Fontà');
  await p.locator('#search-results button').filter({hasText:'Clos Fontà'}).first().waitFor();
  await p.evaluate(()=>window.__map.jumpTo({center:[4.95,47.16],zoom:12}));
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['priorat-classified-fill']}).length===0);
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS: five levels, raster endpoints, 88 classified geometries (20 outlines), unselected map click, limits, 6 wine links, reload, search, cross-region; desktop/mobile KO/EN.');
}finally{await browser.close();}

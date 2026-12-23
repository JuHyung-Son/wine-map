import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/priorat',{recursive:true});
const browser=await launch();
try {
 for(const [width,lang] of [[1440,'ko'],[390,'en']]) {
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${base}/?debug&lang=${lang}`);
  const producers=(await (await p.request.get(base+'/api/producers')).json()).filter(x=>x.region==='priorat');
  assert.equal(producers.length,114);
  assert.equal(producers.filter(x=>x.lonlat).length,107);
  assert.ok(producers.some(x=>x.name==='Adrets del Priorat'));
  const all=await(await p.request.get(base+'/api/us-vineyards/priorat')).json();
  assert.equal(all.features.length,5188);
  assert.ok(all.features.every(f=>f.properties.name===''&&!('partner_id' in f.properties)));
  await p.waitForFunction(()=>window.__map?.getLayer('vineyard-fill'));
  // Keep Burgundy selected: viewport, not navigation, controls parcel loading.
  await p.evaluate(()=>window.__map.jumpTo({center:[.7794,41.1916],zoom:15,pitch:0}));
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill']}).some(f=>f.properties.region==='priorat'),null,{timeout:60000});
  const hit=await p.evaluate(()=>{
   const m=window.__map,w=m.getCanvas().clientWidth;
   for(let y=350;y<700;y+=10)for(let x=60;x<Math.min(w-60,700);x+=10){
    const f=m.queryRenderedFeatures([x,y],{layers:['vineyard-fill']}).find(f=>f.properties.region==='priorat');
    if(f && !m.queryRenderedFeatures([x,y],{layers:['priorat-paratge-label','priorat-classified-fill','priorat-classified-outline','priorat-classified-label']}).length)return {x,y,id:f.properties.id};
   }
   throw Error('No selectable Priorat parcel in viewport');
  });
  await p.mouse.click(hit.x,hit.y);
  await p.locator('.place h2').filter({hasText:lang==='ko'?'포도밭 구역':'Vineyard area'}).waitFor();
  await p.locator('.place').getByText(lang==='ko'?'DOQ Priorat GIS의 포도 재배 필지입니다. 등록 면적·밭 이름·생산자 소유 경계를 뜻하지 않습니다.':'Viticultural parcels from DOQ Priorat GIS. These do not establish registered area, named vineyards, or producer ownership.',{exact:true}).waitFor();
  assert.equal(await p.locator('.place a[href*="opendatacommons"]').count(),0);
  await p.waitForFunction(()=>window.__map.isSourceLoaded(window.__map.getSource('world-imagery')?'world-imagery':'openfreemap'),null,{timeout:60000});
  await p.screenshot({path:`.tmp/shots/priorat/parcels-${width}-${lang}.png`});
  const parcel=await(await p.request.get(base+'/api/us-vineyard/'+hit.id)).json();
  assert.ok(parcel.locality_id);
  await p.getByRole('button',{name:lang==='ko'?'파라헤 이름·경계 보기':'View paratge name and boundary',exact:true}).click();
  await p.locator('.place h2').filter({hasText:parcel.area}).waitFor();
  await p.locator('.place h3').filter({hasText:lang==='ko'?'파라헤 · 이름 있는 지역':'Paratge · named locality'}).waitFor();
  await p.screenshot({path:`.tmp/shots/priorat/paratge-link-${width}-${lang}.png`});
  await p.locator('.place-close').click();
  await p.locator('input[type=search]').fill('Alvaro Palacios');
  await p.locator('#search-results button').filter({hasText:'Alvaro Palacios'}).first().click();
  await p.locator('.place h2').filter({hasText:'Alvaro Palacios'}).waitFor();
  if(width===1440){
   await p.locator('.layer-tile').click();
   await p.getByRole('checkbox',{name:/생산자 위치/}).check();
   await p.keyboard.press('Escape');
   await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).some(f=>f.properties.name==='Alvaro Palacios'));
  }
  await p.screenshot({path:`.tmp/shots/priorat/producer-${width}-${lang}.png`});
  await p.reload();
  await p.waitForFunction(()=>window.__map?.getLayer('vineyard-fill'));
  await p.evaluate(()=>window.__map.jumpTo({center:[-122.4,38.4],zoom:14}));
  // Wait for the local parcels first: an empty or unnamed source layer would pass the check below without testing it.
  await p.waitForFunction(()=>{
   const m=window.__map,options=m.getSource('us-vineyards')?.type==='vector'?{sourceLayer:'vineyards'}:undefined;
   const features=m.querySourceFeatures('us-vineyards',options);
   return features.length>0&&!features.some(f=>f.properties.region==='priorat');
  },null,{timeout:60000});
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('Priorat: 114 producers, 5188 parcels, viewport clicks, sources, search, reload and cross-region passed (desktop KO / mobile EN).');
} finally {await browser.close();}

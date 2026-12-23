import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
const browser=await launch();
try {
 for(const width of [1440,390])for(const lang of ['ko','en']){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const d=await(await p.request.get(base+'/api/priorat')).json();
  const localities=d.entries.filter(e=>e.kind==='paratge');assert.equal(localities.length,469);
  const parcels=await(await p.request.get(base+'/api/us-vineyards/priorat')).json();
  assert.equal(parcels.features.length,5188);
  const byId=new Map(localities.map(e=>[e.id,e]));
  for(const f of parcels.features)assert.equal(byId.get(f.properties.locality_id)?.name,f.properties.area);
  const e=localities.find(e=>e.name==='Socarrats (Gratallops)');assert.ok(e);
  await p.goto(`${base}/?debug&lang=${lang}`);
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-paratge-label'));
  await p.evaluate(center=>window.__map.jumpTo({center,zoom:14,pitch:0}),e.center);
  await p.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['priorat-paratge-label']}).some(f=>f.properties.id===id),e.id);
  await p.waitForFunction(()=>window.__map.isSourceLoaded(window.__map.getSource('world-imagery')?'world-imagery':'openfreemap'),null,{timeout:60000});
  await p.screenshot({path:`.tmp/shots/priorat/paratge-labels-${width}-${lang}.png`});
  const xy=await p.evaluate(center=>{const p=window.__map.project(center);return {x:p.x,y:p.y}},e.center);
  await p.mouse.click(xy.x,xy.y);
  await p.locator('.place h2').filter({hasText:e.name}).waitFor();
  await p.getByRole('button',{name:lang==='ko'?'☆ 저장':'☆ Save',exact:true}).click();
  assert.ok(await p.evaluate(id=>JSON.parse(localStorage.getItem('winegis.library.v1')).saved.some(x=>x.id===id),e.id));
  await p.goto(`${base}/?debug&lang=${lang}&kind=priorat&id=${e.id}&view=${e.center.join(',')},14,0,0`);
  await p.locator('.place h2').filter({hasText:e.name}).waitFor();
  await p.reload();await p.locator('.place h2').filter({hasText:e.name}).waitFor();
  await p.locator('.place-close').click();
  await p.locator('input[type=search]').fill('Socarrats');
  await p.locator('#search-results button').filter({hasText:e.name}).first().click();
  await p.locator('.place h2').filter({hasText:e.name}).waitFor();
  assert.deepEqual(errors,[]);await p.close();
  console.log('PASS paratge labels/click/search/save/share/reload',width,lang);
 }
} finally {await browser.close();}

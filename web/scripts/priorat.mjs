import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/priorat',{recursive:true});
const browser=await launch();
try {
 for(const width of [1440,390]) for(const lang of ['ko','en']) {
  const p=await browser.newPage({viewport:{width,height:900}}), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const background=lang==='en'?'plan':'satellite';
  await p.addInitScript(b=>localStorage.setItem('winegis.basemap',b),background);
  await p.goto(`${base}/?debug&lang=${lang}`);
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-fill')&&window.__map.getSource('priorat-base'),null,{timeout:60000});
  // Pan without selecting Priorat: names and boundaries must already exist.
  await p.evaluate(()=>window.__map.jumpTo({center:[.79,41.21],zoom:11,pitch:0}));
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['priorat-fill']}).length>0&&window.__map.queryRenderedFeatures({layers:['priorat-label']}).length>0);
  assert.equal(await p.evaluate(()=>window.__map.getFilter('priorat-fill')),undefined);
  assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.basemap')),background);
  await p.waitForFunction(()=>window.__map.isSourceLoaded('priorat-base'),null,{timeout:60000});
  if(width===1440)await p.locator('.reels-shortcut-close').click();
  await p.locator('input[type=search]').fill('Gratallops');
  await p.locator('#search-results button').filter({hasText:'Gratallops'}).first().click();
  await p.locator('.place h2').filter({hasText:'Gratallops'}).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.basemap')),background);
  await p.waitForFunction(()=>window.__map.getFilter('priorat-pick')?.[2]?.[1]?.includes('priorat-village-4'));
  await p.waitForFunction(()=>window.__map.isSourceLoaded('priorat-base'),null,{timeout:60000});
  await p.getByRole('button',{name:lang==='ko'?'☆ 저장':'☆ Save',exact:true}).click();
  assert.ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('winegis.library.v1')).saved.some(x=>x.kind==='priorat'&&x.id==='priorat-village-4')));
  const names=await p.evaluate(()=>window.__map.queryRenderedFeatures({layers:['priorat-label']}).map(f=>f.properties.id));
  assert.equal(names.length,new Set(names).size,'one label per village');
  if(width===1440&&lang==='ko'){
   await p.locator('.terrain-ctrl button').click();
   await p.waitForFunction(()=>window.__map.getTerrain()&&window.__map.getPitch()>40);
   await p.waitForFunction(()=>window.__map.queryTerrainElevation([.7794,41.1916])>100,null,{timeout:60000});
   const dem=await p.evaluate(()=>window.__map.getStyle().sources.terrain);
   assert.equal(dem.encoding,'terrarium');assert.ok(dem.tiles[0].includes('/tiles/priorat-terrain/'));
   await p.waitForFunction(()=>window.__map.isSourceLoaded('terrain')&&!window.__map.isMoving(),null,{timeout:60000});
   await p.screenshot({path:'.tmp/shots/priorat/3d.png'});
   await p.locator('.terrain-ctrl button').click();
   await p.waitForFunction(()=>!window.__map.isMoving()&&window.__map.getPitch()===0);
  }
  const wines=await(await p.request.get(base+'/api/wines?place=priorat:priorat-village-4')).json();
  assert.ok(JSON.stringify(wines).includes('clos-mogador-gratallops-rosat'));
  const producer=await(await p.request.get(base+'/api/producer/clos-mogador')).json();
  assert.ok(JSON.stringify(producer).includes('Nelin'));
  await p.screenshot({path:`.tmp/shots/priorat/${width}-${lang}.png`});
  if(width===1440&&lang==='ko'){
   await p.getByRole('button',{name:'Gratallops Vi de Vila Rosat',exact:true}).click();
   await p.locator('.place h2').filter({hasText:'Gratallops Vi de Vila Rosat'}).waitFor();
  }
  await p.locator('.place-close').click();
  await p.locator('.place').waitFor({state:'hidden'});
  // Start without retained highlights: clicking a retained village removes it.
  await p.reload();
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-fill'));
  await p.evaluate(()=>window.__map.jumpTo({center:[.77,41.195],zoom:12}));
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-fill')&&!window.__map.isMoving()&&window.__map.queryRenderedFeatures(window.__map.project([.77,41.195]),{layers:['priorat-fill']}).some(f=>f.properties.id==='priorat-village-4'));
  const at=await p.evaluate(()=>{const q=window.__map.project([.77,41.195]);return {x:q.x,y:q.y};});
  assert.ok(at.x>0&&at.x<width&&at.y>0&&at.y<900,'village point is on screen');
  await p.mouse.click(at.x,at.y);
  await p.locator('.place h2').filter({hasText:'Gratallops'}).waitFor();
  await p.locator('.place-close').click();
  if(width===390)await p.locator('.region-explore').click();
  await p.getByRole('radio',{name:lang==='ko'?'부르고뉴':'Burgundy',exact:true}).click();
  if(width===390)await p.locator('.region-sheet header button').click();
  await p.waitForFunction(()=>window.__map.getLayer('aoc-fill'));
  // Shared selection survives refresh with the same background and locale.
  await p.goto(`${base}/?debug&lang=${lang}&kind=priorat&id=priorat-village-4&view=0.79,41.20,11,0,0`);
  await p.locator('.place h2').filter({hasText:'Gratallops'}).waitFor();
  await p.reload();await p.locator('.place h2').filter({hasText:'Gratallops'}).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.basemap')),background);
  assert.equal(await p.locator('html').getAttribute('lang'),lang);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);await p.close();console.log('PASS Priorat cross-region/search/detail/close/share/reload',width,lang,background);
 }
} finally {await browser.close();}

import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/ribera',{recursive:true});
const browser=await launch();
try{
 for(const width of [1440,390]) for(const lang of ['ko','en']){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const background=lang==='ko'?'satellite':'plan';
  await p.addInitScript(b=>localStorage.setItem('winegis.basemap',b),background);
  await p.goto(`${base}/?debug&lang=${lang}`);
  await p.waitForFunction(()=>window.__map?.getLayer('ribera-boundary-fill'),null,{timeout:90000});
  const producers=await(await p.request.get(base+'/api/producers')).json();
  const rows=producers.filter(x=>x.region==='ribera');
  assert.equal(rows.length,302);
  // Navigate spatially without changing the selected region.
  await p.evaluate(()=>window.__map.jumpTo({center:[-3.8,41.65],zoom:9.5}));
  await p.waitForFunction(()=>window.__map.isSourceLoaded('ribera-boundary'));
  assert.ok(await p.evaluate(()=>window.__map.queryRenderedFeatures({layers:['ribera-boundary-fill']}).length>0));
  if(width===390)await p.locator('.region-explore').click();
  await p.getByRole('radio',{name:lang==='ko'?'리베라 델 두에로':'Ribera del Duero',exact:true}).click();
  if(width===390)await p.locator('.region-sheet header button').click();
  await p.waitForFunction(()=>!window.__map.isMoving());
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).length>0);
  const target=await p.evaluate(()=>{
   const m=window.__map;
   for(const f of m.queryRenderedFeatures({layers:['domaine-dot']})){
    if(!String(f.properties.id).startsWith('ribera-'))continue;
    const q=m.project(f.geometry.coordinates);
    if(document.elementFromPoint(q.x,q.y)===m.getCanvas())return {x:q.x,y:q.y};
   }
  });
  assert.ok(target,'clickable Ribera producer');
  await p.mouse.click(target.x,target.y);
  await p.locator('.place h2').waitFor();
  await p.waitForFunction(()=>window.__map.isSourceLoaded('spain-base'),null,{timeout:90000});
  await p.screenshot({path:`.tmp/shots/ribera/${width}-${lang}.png`});
  await p.reload();
  await p.waitForFunction(()=>window.__map?.getLayer('ribera-boundary-fill'),null,{timeout:90000});
  assert.deepEqual(errors,[]);
  await p.close();
 }
 console.log('Ribera: directory, cross-region boundary, navigation, producer selection, reload; desktop/mobile KO/EN passed');
}finally{await browser.close()}

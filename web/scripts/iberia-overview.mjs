import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/iberia',{recursive:true});
const browser=await launch();
try{
 for(const width of [1440,390]) for(const lang of ['ko','en']){
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('winegis.basemap','satellite'));
  await p.goto(`${base}/?debug&lang=${lang}`);
  await p.waitForFunction(()=>window.__map?.getLayer('world-imagery'),null,{timeout:90000});
  await p.evaluate(()=>window.__map.jumpTo({center:[-1,43],zoom:5.5}));
  await p.waitForFunction(()=>window.__map.isSourceLoaded('world-imagery'),null,{timeout:90000});
  const raster=await p.evaluate(()=>window.__map.getStyle().layers.filter(l=>l.type==='raster').map(l=>({id:l.id,minzoom:l.minzoom})));
  for(const id of ['ortho','spain-base','priorat-base'])assert.ok(raster.find(l=>l.id===id)?.minzoom>=10,id+' hidden in overview');
  await p.screenshot({path:`.tmp/shots/iberia/overview-${width}-${lang}.png`});
  await p.evaluate(()=>window.__map.jumpTo({center:[-3.8,41.65],zoom:9.5}));
  await p.waitForFunction(()=>window.__map.isSourceLoaded('ribera-boundary'));
  const target=await p.evaluate(()=>{
   const m=window.__map;
   for(let y=180;y<480;y+=25)for(let x=420;x<m.getCanvas().clientWidth-60;x+=25){
    if(document.elementFromPoint(x,y)!==m.getCanvas())continue;
    if(m.queryRenderedFeatures([x,y],{layers:['ribera-boundary-fill']}).length&&!m.queryRenderedFeatures([[x-8,y-8],[x+8,y+8]],{layers:['domaine-dot']}).length)return {x,y};
   }
   if(m.getCanvas().clientWidth<500){
    for(let y=180;y<480;y+=20)for(let x=40;x<320;x+=20)
     if(document.elementFromPoint(x,y)===m.getCanvas()&&m.queryRenderedFeatures([x,y],{layers:['ribera-boundary-fill']}).length&&!m.queryRenderedFeatures([[x-8,y-8],[x+8,y+8]],{layers:['domaine-dot']}).length)return {x,y};
   }
  });
  assert.ok(target,'boundary click target');await p.mouse.click(target.x,target.y);
  const input=p.getByRole('textbox',{name:lang==='ko'?'지명 검색':'Search place names'});
  await input.waitFor();
  assert.equal(await p.locator('.place-sec li').count(),118);
  await input.fill('PEÑAFIEL');assert.ok(await p.locator('.place-sec li').count()>0);assert.ok(await p.locator('.place-sec li').count()<118);
  await p.screenshot({path:`.tmp/shots/iberia/region-${width}-${lang}.png`});
  await p.locator('.place-close').click();
  await p.evaluate(()=>window.__map.jumpTo({center:[-3.8,41.65],zoom:12}));
  await p.waitForFunction(()=>window.__map.isSourceLoaded('spain-base'),null,{timeout:90000});
  assert.ok(await p.evaluate(()=>window.__map.getLayer('world-imagery')&&window.__map.getZoom()===12));
  await p.screenshot({path:`.tmp/shots/iberia/detail-${width}-${lang}.png`});
  await p.reload();await p.waitForFunction(()=>window.__map?.getLayer('world-imagery'),null,{timeout:90000});
  assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.basemap')),'satellite');
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS continuous overview and 118-unit boundary panel: desktop/mobile KO/EN');
}finally{await browser.close()}

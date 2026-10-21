import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/ribera-data',{recursive:true});
const browser=await launch();
try{
 for(const width of [1440,390])for(const lang of ['ko','en']){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/?debug&lang='+lang+'&kind=producer&id=ribera-aalto-bodegas-y-vinedos');
  await page.waitForFunction(()=>window.__map?.getLayer('vineyard-line'),null,{timeout:90000});
  await page.getByRole('heading',{name:lang==='ko'?'등록 브랜드·와인':'Registered brands · wines',exact:false}).waitFor();
  assert.ok(await page.getByText('AALTO PS',{exact:true}).count());
  await page.locator('.place-close').click();
  await page.evaluate(()=>window.__map.jumpTo({center:[-4.12,41.61],zoom:13.8}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill']}).some(f=>f.properties.source==='sigpac'),null,{timeout:90000});
  assert.ok(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['ribera-municipal-boundary-label','ribera-municipal-boundary-outline']}).length>0));
  const target=await page.evaluate(()=>{
   const m=window.__map;
   for(let y=180;y<500;y+=8)for(let x=40;x<m.getCanvas().clientWidth-50;x+=8){
    if(document.elementFromPoint(x,y)!==m.getCanvas())continue;
    const f=m.queryRenderedFeatures([x,y],{layers:['vineyard-fill']}).find(f=>f.properties.source==='sigpac');
    if(f)return {x,y,id:f.properties.id};
   }
  });
  assert.ok(target,'SIGPAC click target');
  await page.mouse.click(target.x,target.y);
  await page.getByRole('link',{name:'ITACyL · SIGPAC 2025',exact:true}).waitFor();
  assert.ok((await page.locator('.place').innerText()).includes(lang==='ko'?'DO 인증':'DO certification'));
  assert.equal(await page.locator('.place').getByRole('link',{name:'ODbL 1.0',exact:true}).count(),0);
  await page.screenshot({path:`.tmp/shots/ribera-data/${width}-${lang}.png`});
  // The existing app reloads its URL (producer), not the last map selection.
  await page.reload();
  await page.getByRole('heading',{name:lang==='ko'?'등록 브랜드·와인':'Registered brands · wines',exact:false}).waitFor({timeout:90000});
  await page.locator('.place-close').click();
  await page.waitForFunction(()=>window.__map?.getLayer('vineyard-line'));
  await page.evaluate(()=>window.__map.jumpTo({center:[-4.12,41.61],zoom:13.8}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill']}).some(f=>f.properties.source==='sigpac'),null,{timeout:90000});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Ribera data: brands, municipal reference, viewport parcels, click/source distinction, reload; desktop/mobile KO/EN passed');
}finally{await browser.close()}

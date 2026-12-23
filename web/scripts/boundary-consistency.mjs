import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const browser=await launch();
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const base=process.argv[2]??'http://127.0.0.1:18093';
await mkdir('.tmp/shots',{recursive:true});
try {
 await page.goto(base+'/?debug&lang=ko');
 await page.waitForFunction(()=>window.__map?.isStyleLoaded());
 for(const basemap of ['satellite','atlas']) {
 if(basemap==='atlas') {
  await page.getByRole('button',{name:'레이어',exact:true}).click();
  await page.getByRole('radio',{name:'아틀라스',exact:true}).click();
  await page.getByRole('button',{name:'레이어',exact:true}).click();
  await page.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.getLayer('world-imagery'));
 }
 for(const [name,center,zoom,layer] of [
  ['rhone',[4.9,44.2],10.5,'rh-outline'],
  ['bordeaux',[-.55,44.95],10.5,'bx-outline'],
  ['champagne',[4.02,49.09],11,'cp-commune-outline'],
  ['burgundy',[4.85,47.12],11,'aoc-outline'],
  ['champagne-parcels',[4.05,49.03],14,'cp-parcel-line'],
 ]) {
  await page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom}),{center,zoom});
  await page.waitForFunction(()=>window.__map.areTilesLoaded(),{},{timeout:60000});
  if(name==='champagne-parcels') await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-parcel-line']}).length>0,{},{timeout:60000});
  const count=await page.evaluate(layer=>window.__map.queryRenderedFeatures({layers:[layer]}).length,layer);
  console.log(basemap,name,layer,count);
  assert.ok(count>0,`${name} must render outlines`);
  await page.screenshot({path:`.tmp/shots/boundary-${name}-${basemap}.png`});
 }
 }
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 const grades=page.getByRole('checkbox').first();
 await grades.uncheck();
 for(const id of ['rh-outline','bx-outline','cp-commune-outline','cp-commune-outline-casing','cp-parcel-line'])
  assert.equal(await page.evaluate(id=>window.__map.getLayoutProperty(id,'visibility'),id),'none');
 await grades.check();
 for(const id of ['rh-outline','bx-outline','cp-commune-outline-casing'])
  assert.equal(await page.evaluate(id=>window.__map.getLayoutProperty(id,'visibility'),id),'visible');
 assert.deepEqual(errors,[]);
}finally{await browser.close();}

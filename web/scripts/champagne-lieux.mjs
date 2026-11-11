// CHROME=... node web/scripts/champagne-lieux.mjs http://127.0.0.1:8192
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8192';
const browser=await launch();
const lieu='51030-la-cote-aux-enfants', wine='bollinger-cote-enfants-champagne';
mkdirSync('.tmp/shots',{recursive:true});
try {
 for(const [lang,viewport,fromVineyard,winesTitle] of [
  ['ko',{width:1440,height:900},'포도가 나온 밭','이 밭의 포도를 쓴 와인'],
  ['en',{width:1440,height:900},'Source vineyard','Wines made with grapes from this vineyard'],
  ['ja',{width:390,height:844},'ブドウの産地となった畑','この畑のブドウを使ったワイン'],
 ]) {
  const page=await browser.newPage({viewport});
  await page.route(/google-analytics\.com|googletagmanager\.com|analytics\.google\.com/, route => route.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const ecueil=await (await page.request.get(base+'/api/champagne/51225')).json();
  const glaises=ecueil.lieux.features.find(f=>f.properties.id==='51225-les-glaises');
  assert.ok(glaises,'Les Glaises is in the real local dataset');
  await page.goto(base+'/?debug&lang='+lang);
  await page.waitForFunction(()=>window.__map?.getLayer('cp-lieu-outline'));
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:15.8,bearing:0,pitch:0}),glaises.geometry.coordinates);
  await page.waitForFunction(id=>{
   const m=window.__map;
   return m.queryRenderedFeatures({layers:['cp-lieu-outline']}).some(f=>f.properties.id===id)
    && m.queryRenderedFeatures({layers:['cp-lieu-label']}).some(f=>f.properties.id===id);
  },glaises.properties.id);
  assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['cp-parcel-line','cp-lieu-pick']}).length),0);
  const point=await page.evaluate(coords=>{const {x,y}=window.__map.project(coords);return [x,y];},glaises.geometry.coordinates);
  if(lang==='ko') await page.screenshot({path:'.tmp/shots/champagne-lieux-default.png'});
  await page.mouse.click(...point);
  await page.getByRole('heading',{name:/Les Glaises/i,exact:true}).waitFor();
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['cp-lieu-pick']}).some(f=>f.properties.id===id),glaises.properties.id);
  assert.equal(await page.getByText(winesTitle,{exact:false}).count(),0);
  if(lang==='ko') await page.screenshot({path:'.tmp/shots/champagne-lieux-selected.png'});
  const url=new URL('/',base);
  url.search=new URLSearchParams({debug:'',lang,kind:'wine',id:wine});
  await page.goto(url.href);
  await page.getByText(fromVineyard,{exact:true}).waitFor();
  await page.getByRole('button',{name:/^La Côte Aux Enfants$/i}).click();
  await page.getByRole('heading',{name:/^La Côte Aux Enfants$/i}).waitFor();
  await page.getByRole('heading',{name:new RegExp(winesTitle)}).waitFor();
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['cp-lieu-pick']}).some(f=>f.properties.id===id),lieu);
  await page.getByRole('button',{name:'La Côte aux Enfants Champagne',exact:true}).click();
  await page.getByRole('heading',{name:'La Côte aux Enfants Champagne',exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Champagne named boundaries + wine ↔ lieu: ko/en desktop, ja mobile');
}finally{await browser.close();}

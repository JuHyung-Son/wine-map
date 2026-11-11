// CHROME=... node web/scripts/champagne-producer-pins.mjs http://127.0.0.1:8193
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';

const base=process.argv[2]??'http://127.0.0.1:8193';
const browser=await launch();
const expected={
 'lacourte-godbillon':'RM','louis-brochet':'RM','nicolas-maillart':'NM',
 'brice-allouchery':'RM','a-perrard':'RM','meyel-bernardon':'RM','frederic-savart':'NM','emilien-allouchery':'RM',
 'champagne-rvf-407377':'RM','champagne-rvf-4385590':'RM',
};
mkdirSync('.tmp/shots',{recursive:true});
try {
 for(const [lang,viewport,sourceLabel] of [
  ['ko',{width:1600,height:900},'등록 유형 출처'],
  ['en',{width:1600,height:900},'Registration category source'],
  ['ja',{width:390,height:844},'登録区分の出典'],
 ]) {
  const page=await browser.newPage({viewport});
  await page.route(/google-analytics\.com|googletagmanager\.com|analytics\.google\.com/, route => route.abort());
  page.setDefaultTimeout(25000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error' && msg.text().includes('domaine-'))errors.push(msg.text());});
  // No region button is required: the pins belong to the visible geography.
  await page.goto(base+'/?debug&lang='+lang);
  await page.waitForFunction(()=>window.__map?.getLayer('domaine-registration'));
  const center=lang==='ja' ? [3.95555,49.1877] : [3.954155,49.18757];
  const focus=zoom=>page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom,bearing:0,pitch:0}),{center,zoom});
  await focus(15.8);
  await page.waitForFunction(async()=>{
   const m=window.__map;
   return m.isSourceLoaded('domaines') && (await m.getSource('domaines').getData()).features.some(f=>f.properties.registration==='NM');
  });
  const visible=()=>page.evaluate(()=>{
   const m=window.__map;
   return Object.fromEntries(m.queryRenderedFeatures({layers:['domaine-registration']}).map(f=>[f.properties.id,f.properties.registration]));
  });
  assert.deepEqual(await visible(),{},'registration badges must not appear below zoom 16');
  assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).some(f=>!!f.properties.registration)),false);
  const nearby=lang==='ja' ? ['lacourte-godbillon','nicolas-maillart','frederic-savart'] : Object.keys(expected);
  await focus(lang==='ja' ? 16.1 : 17.1);
  await page.waitForFunction(ids=>{
   const m=window.__map;
   const visible=new Set(m.queryRenderedFeatures({layers:['domaine-registration']}).map(f=>f.properties.id));
   return ids.every(id=>visible.has(id));
  },nearby);
  const pins=await visible();
  if(lang!=='ja') assert.deepEqual(pins,expected);
  else for(const [id,code] of Object.entries(pins)) assert.equal(code,expected[id]);
  if(lang==='ko') await page.screenshot({path:'.tmp/shots/champagne-ecueil-rm-nm-expanded.png'});

  const point=await page.evaluate(()=>{
   const m=window.__map;
   const f=m.queryRenderedFeatures({layers:['domaine-dot']}).find(f=>f.properties.id==='frederic-savart');
   const {x,y}=m.project(f.geometry.coordinates);
   return [x,y];
  });
  await page.mouse.click(...point);
  await page.getByRole('heading',{name:'Frédéric Savart',exact:true}).waitFor();
  assert.match(await page.getByTitle(sourceLabel,{exact:true}).innerText(),/^NM · Négociant Manipulant$/);
  assert.match(await page.getByText(/1 Chemin de Sacy/).innerText(),/Écueil/);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Écueil registration pins: threshold, only verified pins, cellar details; ko/en desktop, ja mobile');
} finally {await browser.close();}

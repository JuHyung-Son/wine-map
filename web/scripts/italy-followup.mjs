// Real local tiles + source-backed relations. No production traffic or writes.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const out='.tmp/shots/italy-followup';mkdirSync(out,{recursive:true});
const browser=await launch(),errors=[];
try{
 for(const [lang,width,height] of [['ko',1440,1000],['en',390,844]]){
  const page=await browser.newPage({viewport:{width,height}}),tiles=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.ok()&&r.url().includes('/ign/maps/it-'))tiles.add(r.url().split('/maps/')[1].split('/')[0]);});
  await page.goto(`${base}/?lang=${lang}&debug`);await page.waitForFunction(()=>!!window.__map);
  await page.evaluate(()=>window.__map.jumpTo({center:[8.075,44.705],zoom:12.5}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['barbaresco-municipal-boundary-outline']}).length>0);
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).filter(f=>f.geometry.coordinates[0]>8&&f.geometry.coordinates[0]<8.2).length>=5);
  await page.waitForFunction(()=>window.__map.isSourceLoaded('it-piemonte-imagery'),null,{timeout:60000});
  assert.ok(tiles.has('it-piemonte-imagery'),'Piemonte imagery did not load');
  await page.screenshot({path:`${out}/barbaresco-${lang}.png`});
  await page.evaluate(zoom=>window.__map.jumpTo({center:[11.37,43.49],zoom}),width<600?10.3:11.4);
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['italy-units-geography-label']}).length>=2);
  await page.waitForFunction(()=>window.__map.isSourceLoaded('it-toscana-imagery'),null,{timeout:60000});
  assert.ok(tiles.has('it-toscana-imagery'),'Toscana imagery did not load');
  await page.screenshot({path:`${out}/chianti-${lang}.png`});
  // Click a real UGA label while the navigation still starts in Burgundy.
  const point=await page.evaluate(()=>{const m=window.__map;const f=m.queryRenderedFeatures({layers:['italy-units-geography-label']}).find(f=>f.properties.name==='Radda');if(!f)throw Error('Radda label missing');const p=m.project(f.geometry.coordinates);return{x:p.x,y:p.y};});
  await page.mouse.click(point.x,point.y);await page.waitForFunction(()=>document.querySelector('.place h2')?.textContent==='Radda');
  assert.match(await page.locator('.place').innerText(),/UGA/);
  await page.locator('.place-close').click();
  const search=async(q,name)=>{await page.locator('.search input').fill(q);const option=page.locator('#search-results [role="option"]').filter({hasText:name}).first();await option.waitFor();await option.locator('button').first().click();await page.waitForFunction(n=>document.querySelector('.place h2')?.textContent===n,name);};
  await search('Salvestro','IGT Toscana Rosso Salvestro');
  await page.locator('.place .facts button').filter({hasText:'Toscana'}).click();
  await page.waitForFunction(()=>document.querySelector('.place h2')?.textContent==='Toscana');
  assert.match(await page.locator('.origin-facts').innerText(),/IGT/);assert.doesNotMatch(await page.locator('.origin-facts').innerText(),/DOCG · DOP/);
  await search('Vigna Borgese','Barbaresco DOCG Albesani Vigna Borgese');
  assert.equal(await page.locator('.place .facts button').filter({hasText:'Vigna Borgese'}).count(),0);
  if(lang==='en')assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
  await page.screenshot({path:`${out}/vigna-${lang}.png`});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: actual Piemonte/Toscana imagery, independent legal/admin layers, UGA selection, IGT origin identity, Vigna wine retained without removed vineyard link, Korean desktop/English mobile');
}finally{await browser.close();}

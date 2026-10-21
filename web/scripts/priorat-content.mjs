import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/priorat',{recursive:true});
const browser=await launch();
try {
 const api=await browser.newPage();
 const list=(await(await api.request.get(base+'/api/producers')).json()).filter(p=>p.region==='priorat');
 assert.equal(list.length,114);assert.equal(list.filter(p=>p.lonlat).length,107);
 const details=[];
 for(const p of list){const response=await api.request.get(base+'/api/producer/'+p.id);assert.equal(response.status(),200);details.push(await response.json());}
 assert.equal(details.reduce((n,p)=>n+p.wines.length,0),474);
 assert.equal(details.filter(p=>p.wines.length).length,111);
 for(const p of details){assert.ok(p.profile.text_ko.length>20);assert.ok(p.profile.sources.length);}
 const mas=details.find(p=>p.name==='Celler Mas Doix');assert.ok(mas);
 await api.close();
 for(const width of [1440,390])for(const lang of ['ko','en']){
  const p=await browser.newPage({viewport:{width,height:900}}), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const heading=lang==='ko'?'생산자 이야기':'Producer story';
  await p.goto(`${base}/?debug&lang=${lang}&kind=producer&id=${mas.id}&view=0.85,41.21,12,0,0`);
  await p.waitForFunction(()=>!!window.__map);
  await p.locator('.place h2').filter({hasText:mas.name}).waitFor();
  const story=p.locator('.place-sec').filter({has:p.locator('h3').filter({hasText:heading})});
  await story.waitFor();assert.ok((await story.locator('.story').innerText()).length>50);
  if(lang==='en')assert.doesNotMatch(await story.locator('.story').innerText(),/[가-힣]/);
  assert.ok(await story.locator('a[href^="https://"]').count());
  assert.equal(await p.locator('.place .cuvees li').count(),mas.wines.length);
  await p.waitForFunction(()=>window.__map.loaded() && window.__map.areTilesLoaded() && !window.__map.isMoving(),null,{timeout:60000});
  await p.screenshot({path:`.tmp/shots/priorat/content-${width}-${lang}.png`});
  await p.reload();await p.locator('.place h3').filter({hasText:heading}).waitFor();
  await p.locator('.place .cuvees button').filter({hasText:'1902'}).first().click();
  await p.locator('.place h2').filter({hasText:'1902'}).waitFor();
  await p.locator('.place').getByText(/2023/).first().waitFor();
  assert.ok(await p.locator('.place a[href^="https://"]').count());
  await p.locator('.place-close').click();
  await p.locator('input[type=search]').fill('Roumier');
  await p.locator('#search-results button').filter({hasText:'Georges Roumier'}).first().click();
  await p.locator('.place h2').filter({hasText:'Roumier'}).waitFor();
  assert.equal(await p.locator('.place h3').filter({hasText:heading}).count(),0);
  assert.ok(await p.locator('.place .cuvees li').count());
  assert.deepEqual(errors,[]);await p.close();
 }
 console.log('PASS: 114 profiles, 474 wines / 111 producers, 107 locations; KO/EN desktop/mobile profile, sources, wine details, reload, Burgundy regression.');
}finally{await browser.close();}

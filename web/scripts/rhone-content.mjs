import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8092';
const producers=JSON.parse(readFileSync(new URL('../../content/producers.json',import.meta.url))).filter(p=>p.region==='rhone');
const browser=await launch();
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const p of producers){
  const res=await page.request.get(base+'/api/producer/'+p.id);assert.equal(res.status(),200,p.id);
  const got=await res.json();assert.equal(got.wines.length,p.wines.length,p.id);
  for(const w of got.wines){
   const expected=p.wines.find(x=>x.id===w.id);assert.ok(expected);
   assert.equal(w.source_type,expected.source_type??p.source_type);
   if(expected.appellation)assert.equal(w.appellation.ref,expected.appellation);
  }
 }
 // Detail responses: bounded groups, one read per cuvée.
 const wines=producers.flatMap(p=>p.wines);
 for(let i=0;i<wines.length;i+=4)await Promise.all(wines.slice(i,i+4).map(async w=>{
  const r=await page.request.get(base+'/api/wine/'+w.id);assert.equal(r.status(),200,w.id);
  const d=await r.json();assert.equal(d.wine.id,w.id);assert.equal(d.wine.source_type,w.source_type);
 }));
 await page.goto(base+'/?debug&lang=en');
 await page.waitForFunction(()=>!!window.__map);
 for(const p of producers){
  await page.locator('.search input').fill(p.name);
  await page.locator('#search-results button').filter({hasText:p.name}).filter({has:page.locator('.r-meta').filter({hasText:/(Cuvées:|뀌베) [0-9]|[0-9]+ wines/})}).first().click();
  await page.locator('.place h2').getByText(p.name,{exact:true}).waitFor();
  assert.equal(await page.locator('.cuvees > li').count(),p.wines.length,p.id);
 }
 await page.close();
 for(const width of [1440,390]){
  const p=await browser.newPage({viewport:{width,height:950}});p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/?debug&lang=ko');
  await p.locator('.search input').fill('Domaine Auguste Clape');
  await p.locator('#search-results button').filter({hasText:'Domaine Auguste Clape'}).first().click();
  await p.locator('.place').getByText('2차 자료 포함',{exact:true}).waitFor();
  await p.locator('.cuvees button').filter({hasText:/^Cornas$/}).click();
  await p.getByLabel('뀌베 정보').getByText('2차 자료 포함',{exact:true}).waitFor();
  if(width===390) await p.getByRole('button',{name:/지역 탐색/}).click();
  await p.getByRole('button',{name:'English',exact:true}).click();
  if(width===390) await p.keyboard.press('Escape');
  await p.locator('.place').getByText('Includes secondary sources',{exact:true}).waitFor();
  const panel=p.locator('.place');assert.doesNotMatch(await panel.evaluate(el=>{const c=el.cloneNode(true);c.querySelectorAll('.place-ko').forEach(n=>n.remove());return c.textContent;}),/[가-힣]/);
  await panel.locator('.facts button').first().click();
  await p.waitForFunction(()=>window.__map&&!window.__map.isMoving());
  assert.ok((await p.locator('.place').innerText()).includes('Cornas'));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.screenshot({path:`.tmp/shots/rhone-content-${width}.png`});await p.close();
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,producers:producers.length,wines:wines.length,checks:['all producer searches','all producer and wine APIs','AOC links','secondary badges','KO/EN','desktop/mobile navigation']}));
}finally{await browser.close();}

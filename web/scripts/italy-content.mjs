// Local collected-data regression. Every count and click is asserted; no empty substitutes.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090',out='.tmp/shots/italy-content';mkdirSync(out,{recursive:true});
const expected=JSON.parse(readFileSync('content/producers.json','utf8')).flatMap(p=>p.wines);
const browser=await launch(),errors=[];
try {
 for(const [lang,width,height] of [['ko',1440,1000],['en',390,844]]) {
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  page.on('pageerror',e=>errors.push(e.message));await page.goto(`${base}/?debug&lang=${lang}`);await page.waitForFunction(()=>!!window.__map);
  const nav=async()=>{if(mobile)await page.locator('.region-explore').click();};
  for(const [id,ko,en] of [['barolo','바롤로','Barolo'],['barbaresco','바르바레스코','Barbaresco'],['chianti-classico','키안티 클라시코','Chianti Classico'],['etna','에트나','Etna']]) {
   const count=expected.filter(w=>w.appellation===`origin:${id}`).length;assert.ok(count>=60);
   const api=await(await page.request.get(`${base}/api/wines?place=origin:${id}`)).json();assert.equal(api.wines.length,count);
   await nav();await page.getByRole('radio',{name:lang==='ko'?ko:en,exact:true}).click();
   await page.getByRole('button',{name:lang==='ko'?'산지 정보':'Region information',exact:true}).click();
   await page.waitForFunction(n=>document.querySelectorAll('.place .cuvees > li').length===n,count);
   const first=api.wines[0];await page.locator('.place .cuvees > li').first().locator('.muted button').click();
   await page.waitForFunction(name=>document.querySelector('.place h2')?.textContent===name,first.name);
   assert.match(await page.locator('.place').innerText(),id==='etna'?/DOC/:/DOCG/);
   assert.ok((await page.locator('.place a[href^="https://"]').count())>0,'missing source links');
   if(lang==='en')assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
   await page.locator('.place .facts button').first().click();
   await page.waitForFunction(n=>document.querySelectorAll('.place .cuvees > li').length===n,count);
   await page.locator('.place .cuvees > li').first().locator('button').first().click();
   await page.waitForFunction(name=>document.querySelector('.place h2')?.textContent===name,first.producer_name);
   assert.ok(await page.locator('.place .cuvees li').count()>0,'producer lost its wines');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(id==='chianti-classico')await page.screenshot({path:`${out}/${width}-${lang}.png`});
   await page.locator('.place-close').click();
  }
  // Vineyard data is viewport-driven even while a different navigation region is selected.
  await nav();await page.getByRole('radio',{name:lang==='ko'?'부르고뉴':'Burgundy',exact:true}).click();
  if(mobile)await page.locator('.region-sheet').getByRole('button',{name:'Close',exact:true}).click();
  await page.waitForFunction(()=>!window.__map.isMoving());
  await page.evaluate(()=>window.__map.jumpTo({center:[7.96,44.61],zoom:14}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill']}).some(f=>f.properties.id.startsWith('it-osm-')));
  const hit=await page.evaluate(()=>{
   const m=window.__map;
   for(const f of m.queryRenderedFeatures({layers:['vineyard-fill']})){
    if(!f.properties.id.startsWith('it-osm-'))continue;
    const p=m.project(typeof f.properties.center==='string'?JSON.parse(f.properties.center):f.properties.center);
    if(p.x>70&&p.x<innerWidth-70&&p.y>120&&p.y<innerHeight-180)return {id:f.properties.id,x:p.x,y:p.y};
   }
  });assert.ok(hit,'no clickable in-viewport vineyard');await page.mouse.click(hit.x,hit.y);
  await page.waitForFunction(()=>document.querySelector('.place')?.textContent.includes('OpenStreetMap'));
  assert.match(await page.locator('.place').innerText(),lang==='ko'?/소유 경계가 아닙니다/:/ownership boundaries/);
  await page.screenshot({path:`${out}/vineyards-${lang}.png`});await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: collected counts, origin → wine → origin → producer, KO desktop/EN mobile, source links, viewport vineyard selection while Burgundy selected');
} finally {await browser.close();}

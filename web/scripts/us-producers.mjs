import assert from 'node:assert/strict';
import fs from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const manifest=JSON.parse(fs.readFileSync(new URL('../../docs/us-producers-2026-10-19.json',import.meta.url)));
const current=JSON.parse(fs.readFileSync(new URL('../../content/producers.json',import.meta.url)));
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
 for(const row of manifest.producers){
  const res=await page.request.get(base+'/api/producer/'+row.id);assert.equal(res.status(),200,row.id);
  const p=await res.json(),expected=current.find(x=>x.id===row.id);assert.ok(expected,row.id);assert.equal(p.wines.length,expected.wines.length,row.id);assert.ok(p.wines.length>=row.wines,row.id);assert.deepEqual(p.lonlat,expected.lonlat);
  assert.ok(p.ko && p.sources.length);assert.equal(p.source_type,'official');
  const search=await (await page.request.get(base+'/api/search?q='+encodeURIComponent(p.ko)+'&limit=12')).json();
  assert.ok(search.results.some(x=>x.type==='producer'&&x.id===row.id),'KO search '+row.id);
  for(const w of p.wines){assert.ok(w.source_url);for(const v of w.vineyards??[]){const place=await (await page.request.get(base+'/api/wines?place='+v.ref)).json();assert.ok(place.wines.some(x=>x.id===w.id));}}
 }
 const a=await (await page.request.get(base+'/api/producer/aubert')).json();
 assert.equal(a.region,'napa');assert.equal(a.wines.find(x=>x.id==='aubert-cix-chardonnay').vineyards[0].region,'sonoma');
 await page.goto(base+'/?debug&lang=ko');
 const search=page.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'});
 for(const [q,name,wine] of [['하이츠','Heitz Cellar','Martha’s Vineyard Cabernet Sauvignon'],['마르티넬리','Martinelli','Giuseppe & Luisa Zinfandel'],['페너 애쉬','Penner-Ash Wine Cellars','Shea Vineyard Pinot Noir']]){
  await search.fill(q);await page.getByRole('option').filter({hasText:new RegExp('^'+name)}).click();
  await page.getByRole('heading',{name,exact:true}).waitFor();
  await page.getByRole('button',{name:wine}).click();
  await page.getByRole('heading',{name:wine,exact:true}).waitFor();
  await page.getByLabel('뀌베 정보').getByRole('button',{name,exact:true}).click();
  await page.getByRole('heading',{name,exact:true}).waitFor();
 }
 await page.waitForFunction(()=>!!window.__map);
 await page.screenshot({path:'.tmp/shots/us-producers-ko.png'});
 await page.getByRole('button',{name:'English',exact:true}).click();
 await page.getByRole('heading',{name:'Penner-Ash Wine Cellars',exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:'.tmp/shots/us-producers-mobile.png'});
 assert.deepEqual(errors,[]);
 console.log(`PASS: ${manifest.producers.length} original producers preserved and matched to current catalog; Korean search, vineyard backlinks, cross-region identity, producer/wine round trips, mobile`);
} finally{await browser.close();}

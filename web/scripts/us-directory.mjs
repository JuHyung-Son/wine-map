import assert from 'node:assert/strict';
import fs from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const report=JSON.parse(fs.readFileSync(new URL('../../docs/us-producer-directory-2026-10-19.json',import.meta.url)));
const added=report.rows.filter(r=>r.status==='added');
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
try {
 for(const row of added){
  const res=await page.request.get(base+'/api/producer/'+row.id);assert.equal(res.status(),200,row.id);
  const p=await res.json();assert.equal(p.name,row.name);assert.equal(p.site,row.site);assert.ok(p.sources.includes(row.source));
  assert.equal(p.source_type,'official');assert.equal(p.lonlat,null);assert.ok(Array.isArray(p.wines)); // Directory entries may later gain sourced wines.
 }
 await page.goto(base+'/?debug&lang=ko');
 for(const name of ['Abbelone Vineyard','Trombetta Family Wines','001 Vintners']) {
  const row=added.find(r=>r.name===name);assert.ok(row,name);
  const result=await (await page.request.get(base+'/api/search?q='+encodeURIComponent(name)+'&limit=12')).json();
  assert.ok(result.results.some(r=>r.id===row.id&&r.type==='producer'),name);
  await page.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}).fill(name);
  await page.getByRole('option').filter({hasText:name}).first().click();
  await page.getByRole('heading',{name,exact:true}).waitFor();
  await page.getByText('생산자는 등록되어 있지만 뀌베 목록은 아직 수집하지 않았습니다.',{exact:true}).waitFor();
 }
 await page.getByRole('button',{name:'English',exact:true}).click();
 await page.getByText('The producer is registered, but its wine list has not yet been collected.',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:'.tmp/shots/us-directory-mobile.png'});
 console.log(`PASS: ${added.length} imported records, sources, no invented coordinates/wines, three-region search/detail, English and mobile`);
} finally {await browser.close();}

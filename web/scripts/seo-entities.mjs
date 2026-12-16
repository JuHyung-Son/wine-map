import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname,'127.0.0.1');
const entities=JSON.parse(readFileSync(new URL('../src/pages/entityGuides.json',import.meta.url)));
const sitemap=await (await fetch(base+'/sitemap.xml')).text();
mkdirSync('.tmp/shots/seo',{recursive:true});
const b=await launch();
try{
 for(const mobile of [false,true]){
  const c=await b.newContext({javaScriptEnabled:false,viewport:mobile?{width:390,height:844}:{width:1280,height:900}});
  const p=await c.newPage();
  for(const lang of ['ko','en'])for(const g of entities){
   const path=`/${lang}/${g.item.kind==='producer'?'producers':'regions'}/${g.slug}`;
   const response=await p.goto(base+path);
   assert.equal(response.status(),200,path);
   assert.equal(await p.locator('html').getAttribute('lang'),lang);
   assert.equal(await p.locator('h1').count(),1);
   assert.equal(await p.locator('script').count(),0);
   assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),'https://winegis.com'+path);
   assert.ok(sitemap.includes('https://winegis.com'+path));
   const link=await p.locator('.region-map-link').getAttribute('href');
   const q=new URL(link,base).searchParams;
   assert.equal(q.get('lang'),lang);
   assert.equal(q.get('region'),g.region);
   if (g.item.kind==='origin'||g.item.kind==='origin-unit') assert.equal(q.get('focus'),g.item.id);
   else { assert.equal(q.get('kind'),g.item.kind);assert.equal(q.get('id'),g.item.id); }
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path);
   if(lang==='en')assert.doesNotMatch(await p.locator('main').innerText(),/[가-힣]/);
   for(const l of ['ko','en']) assert.equal(await p.locator(`link[hreflang=${l}]`).getAttribute('href'),'https://winegis.com'+path.replace('/'+lang+'/', '/'+l+'/'));
   if(['meursault','duckhorn-vineyards'].includes(g.slug))await p.screenshot({path:`.tmp/shots/seo/${g.slug}-${lang}-${mobile?'mobile':'desktop'}.png`,fullPage:true});
  }
  await c.close();
 }
 // Every advertised item exists in the server data; missing connections cannot silently pass.
 const catalog=await (await fetch(base+'/api/origins')).json();
 for(const g of entities){
  if(g.item.kind==='origin'||g.item.kind==='origin-unit'){
   const entries=g.item.kind==='origin'?catalog.origins:catalog.units;
   assert.ok(entries.some(x=>x.id===g.item.id&&x.boundary?.bbox),g.slug);
   continue;
  }
  const res=await fetch(`${base}/api/${g.item.kind}/${g.item.id}`);
  assert.equal(res.status,200,g.slug);assert.equal((await res.json()).id,g.item.id);
 }
 for(const [lang,slug,kind] of [['ko','meursault','climat'],['en','montrachet','climat'],['en','duckhorn-vineyards','producer']]){
  const c=await b.newContext();const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${base}/${lang}/${kind==='producer'?'producers':'regions'}/${slug}`);
  await p.locator('.region-map-link').click();
  await p.goto(p.url()+'&debug');
  await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
  await p.locator('.place h2').waitFor({timeout:90000});
  const data=await (await fetch(`${base}/api/${kind}/${slug}`)).json();
  const title=await p.locator('.place h2').innerText();
  assert.ok(title.includes(data.name)||title.includes(data.ko),title);
  assert.equal(await p.locator('html').getAttribute('lang'),lang);
  assert.deepEqual(errors,[]);
  await c.close();
 }
 console.log(`PASS ${entities.length} entity guides, desktop/mobile no-JS, data links, 3 map entry flows`);
}finally{await b.close();}

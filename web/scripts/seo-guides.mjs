import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname,'127.0.0.1');
mkdirSync('.tmp/shots/seo',{recursive:true});
const b=await launch();
const guides=[['burgundy','burgundy',[4.86,47.12]],['barolo','barolo',[7.98,44.615]],['napa-valley','napa',[-122.425,38.45]]];
try{
 const sitemap=await (await fetch(base+'/sitemap.xml')).text();
 for(const mobile of [false,true]){
  const c=await b.newContext({javaScriptEnabled:false,locale:'en-US',viewport:mobile?{width:390,height:844}:{width:1280,height:900}});
  const p=await c.newPage();
  for(const lang of ['ko','en']) for(const [slug,region] of guides){
   const path='/'+lang+'/regions/'+slug;
   const res=await p.goto(base+path);
   assert.equal(res.status(),200);
   assert.equal(await p.locator('html').getAttribute('lang'),lang);
   assert.equal(await p.locator('h1').count(),1);
   assert.ok((await p.locator('main').innerText()).length>500);
   if(lang==='en')assert.doesNotMatch(await p.locator('main').innerText(),/[가-힣]/);
   assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),'https://winegis.com'+path);
   assert.equal(await p.locator('link[hreflang=ko]').getAttribute('href'),'https://winegis.com/ko/regions/'+slug);
   assert.equal(await p.locator('link[hreflang=en]').getAttribute('href'),'https://winegis.com/en/regions/'+slug);
   assert.equal(await p.locator('.region-map-link').getAttribute('href'),'/?lang='+lang+'&region='+region);
   assert.ok(sitemap.includes('https://winegis.com'+path));
   assert.equal(await p.locator('script').count(),0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await p.screenshot({path:'.tmp/shots/seo/'+slug+'-'+lang+'-'+(mobile?'mobile':'desktop')+'.png',fullPage:true});
   const other=lang==='ko'?'en':'ko';await p.locator('.page-top a[hreflang="'+other+'"]').click();
   assert.equal(new URL(p.url()).pathname,'/'+other+'/regions/'+slug);
   assert.equal(await p.locator('html').getAttribute('lang'),other);
  }
  await c.close();console.log('PASS no-JS metadata, content, language links, layout',mobile?'mobile':'desktop');
 }
 // Each regional entry must open that region, preserving the chosen basemap and language.
 for(const [slug,region,center] of guides){
  const c=await b.newContext({viewport:{width:1280,height:900}});
  await c.addInitScript(()=>{localStorage.setItem('winegis.language','ko');localStorage.setItem('winegis.basemap','plan');});
  const p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/en/regions/'+slug+'?lang=ko');
  assert.equal(await p.locator('html').getAttribute('lang'),'en','path wins without redirect or storage dependence');
  await p.locator('.region-map-link').click();
  await p.waitForSelector('.maplibregl-canvas',{timeout:90000});
  await p.goto(p.url()+'&debug');
  await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
  const actual=await p.evaluate(()=>({center:window.__map.getCenter().toArray(),lang:document.documentElement.lang,base:localStorage.getItem('winegis.basemap')}));
  assert.equal(actual.lang,'en');assert.equal(actual.base,'plan');
  assert.ok(Math.abs(actual.center[0]-center[0])<1 && Math.abs(actual.center[1]-center[1])<1,JSON.stringify(actual));
  assert.match(await p.locator('.region-seg button[aria-checked=true]').innerText(),new RegExp(region,'i'));
  assert.deepEqual(errors,[]);
  await c.close();console.log('PASS map entry',region);
 }
 console.log('PASS SEO guides');
}finally{await b.close();}

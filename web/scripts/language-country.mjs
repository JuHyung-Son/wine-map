// Local only: simulated CloudFront countries, persistence, explicit links and Japanese UI.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Use a local server');
const browser=await launch(), errors=[];
mkdirSync('.tmp/shots/language-ja',{recursive:true});
async function noKorean(page) {
 const leaks=await page.locator('body').evaluate(body=>{
  const found=[], walk=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){
   const n=walk.currentNode,p=n.parentElement;
   if(p?.checkVisibility()&&!p.closest('.language-switcher')&&/[가-힣]/.test(n.textContent))found.push(n.textContent.trim());
  }
  for(const p of body.querySelectorAll('[title],[aria-label],[placeholder]'))if(p.checkVisibility()&&!p.closest('.language-switcher'))for(const k of ['title','aria-label','placeholder'])if(/[가-힣]/.test(p.getAttribute(k)??''))found.push(p.getAttribute(k));
  return [...new Set(found)];
 });
 assert.deepEqual(leaks,[]);
}
try {
 for(const [country,expected] of [['KR','ko'],['JP','ja'],['US','en'],['FR','en'],['','en'],[null,'en']]){
  const ctx=await browser.newContext({locale:country==='KR'?'ja-JP':'ko-KR'});
  let current=country,requests=0;
  await ctx.route('**/api/locale',route=>{requests++;return current===null?route.fulfill({status:503}):route.fulfill({json:{country:current}});});
  const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/about?lang=unsupported');await p.locator('h1').waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'),expected);
  assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.language')),expected);
  current=country==='KR'?'JP':'KR';
  await p.goto(base+'/about');await p.locator('h1').waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'),expected);assert.equal(requests,1);
  await p.getByRole('button',{name:'日本語',exact:true}).click();
  await p.goto(base+'/about');await p.locator('h1').waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'),'ja');await noKorean(p);assert.equal(requests,1);
  await p.goto(base+'/about?lang=en');await p.locator('h1').waitFor();
  assert.equal(await p.locator('html').getAttribute('lang'),'en');assert.equal(requests,1);
  await ctx.close();
 }
 const ctx=await browser.newContext({locale:'en-US'});
 let requests=0;await ctx.route('**/api/locale',route=>{requests++;return route.fulfill({json:{country:'KR'}});});
 const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?lang=ja&debug');await p.waitForFunction(()=>!!window.__map);
 assert.equal(requests,0,'explicit Japanese must bypass country lookup');
 await noKorean(p);
 const search=p.locator('input[role=combobox]');await search.fill('Bonnes-Mares');await p.locator('#search-results [role=option]').first().waitFor();await search.press('Enter');
 await p.locator('.place h2').filter({hasText:'Bonnes-Mares'}).waitFor();
 await p.waitForFunction(()=>!window.__map.isMoving()&&window.__map.areTilesLoaded());await noKorean(p);
 const before=await p.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()}));
 for(const name of ['한국어','English','日本語'])await p.getByRole('button',{name,exact:true}).click();
 assert.deepEqual(await p.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()})),before);
 await noKorean(p);await p.screenshot({path:'.tmp/shots/language-ja/desktop.png'});
 await p.getByRole('button',{name:'閉じる',exact:true}).first().click();
 // Move to a different region, retaining language and the selected basemap.
 await p.evaluate(()=>{window.__map.jumpTo({center:[-0.58,44.84],zoom:11});});
 await p.waitForFunction(()=>window.__map.areTilesLoaded());await noKorean(p);
 await p.reload();await p.waitForFunction(()=>!!window.__map);
 assert.equal(await p.locator('html').getAttribute('lang'),'ja');
 for(const route of ['about','guide','privacy','contact']){
  await p.goto(base+'/'+route);await p.locator('h1').waitFor();await noKorean(p);
 }
 await p.goto(base+'/ja/regions/burgundy');await p.locator('h1').waitFor();
 assert.equal(await p.locator('html').getAttribute('lang'),'ja');
 assert.ok(await p.getByRole('link',{name:'日本語',exact:true}).isVisible());
 await p.setViewportSize({width:390,height:844});
 await p.goto(base+'/?lang=ja&debug');await p.waitForFunction(()=>!!window.__map&&window.__map.areTilesLoaded());await noKorean(p);
 await p.screenshot({path:'.tmp/shots/language-ja/mobile-map.png'});
 await p.locator('.region-explore').click();
 const language=p.getByRole('button',{name:'日本語',exact:true});
 await language.waitFor();await language.scrollIntoViewIfNeeded();await noKorean(p);
 await p.getByRole('button',{name:'English',exact:true}).click();
 await language.click();assert.equal(await p.locator('html').getAttribute('lang'),'ja');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 const fits=await p.locator('.region-sheet .language-switcher').evaluate(el=>{
  const a=el.getBoundingClientRect(),b=el.closest('dialog').getBoundingClientRect();
  return a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
 });assert.ok(fits,'three language choices fit the mobile sheet');
 await p.screenshot({path:'.tmp/shots/language-ja/mobile.png'});
 await ctx.close();assert.deepEqual(errors,[]);
 console.log('PASS: first-country defaults, persistence, manual/URL priority, Japanese map/detail/pages/guides, live switching, mobile');
} finally {await browser.close();}

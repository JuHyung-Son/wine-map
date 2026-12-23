// English UI, live switching without losing selection, mobile, static pages.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { launch } from "./browser.mjs";
const base=process.argv[2]??"http://127.0.0.1:8090";
assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Use a local server');
const browser=await launch();
const errors=[];
mkdirSync('.tmp/shots/language',{recursive:true});
try {
 const ctx=await browser.newContext({locale:'en-US'});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 const english=async(target=page)=>{
   const leaks=await target.locator('body').evaluate(el=>{
     const out=[];const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
     while(walk.nextNode()) {const n=walk.currentNode,p=n.parentElement;if(!p||p.closest('.language-switcher,a[hreflang]')||!p.checkVisibility())continue;if(/[가-힣]/.test(n.textContent))out.push(n.textContent.trim());}
     for(const p of el.querySelectorAll('[title],[aria-label],[placeholder]'))if(p.checkVisibility()&&!p.closest('.language-switcher,a[hreflang]'))for(const k of ['title','aria-label','placeholder']){const s=p.getAttribute(k);if(s&&/[가-힣]/.test(s))out.push(k+': '+s);}
     return [...new Set(out)];
   });
   assert.deepEqual(leaks,[],`Korean text in English: ${leaks.join('\n')}`);
 };
 await page.goto(base+'/?debug');await page.waitForFunction(()=>!!window.__map);
 assert.equal(await page.locator('html').getAttribute('lang'),'en');await english();
 const search=page.locator('input[role=combobox]');
 await search.fill('Bonnes-Mares');await page.locator('#search-results [role=option] button').filter({hasText:'Bonnes-Mares'}).click();
 await page.locator('.place h3').filter({hasText:'Name origin'}).waitFor();await english();
 await page.waitForFunction(()=>!window.__map.isMoving());
 const before=await page.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()}));
 const title=await page.locator('.place h2').innerText();
 await page.getByRole('button',{name:'한국어',exact:true}).click();
 await page.locator('html[lang=ko]').waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'ko');
 await page.getByRole('button',{name:'English',exact:true}).click();await english();
 assert.equal(await page.locator('.place h2').innerText(),title);
 const after=await page.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()}));
 assert.deepEqual(after,before,'language switch changed map camera');
 await page.getByRole('button',{name:'Layers',exact:true}).click();await english();
 await page.getByRole('button',{name:'Layers',exact:true}).click();
 await page.goto(base+'/?debug&lang=en');await page.waitForFunction(()=>!!window.__map);
 await page.getByRole('button',{name:'Grand Cru tour',exact:true}).click();await english();
 await page.screenshot({path:'.tmp/shots/language/tour.png'});
 for(const route of ['about','guide','privacy','contact']){
  await page.goto(base+'/'+route);await page.locator('h1').waitFor();await english();
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  if(route==='privacy') await page.screenshot({path:'.tmp/shots/language/privacy.png',fullPage:true});
 }
 const mobile=await ctx.newPage();
 mobile.on('pageerror',e=>errors.push(e.message));
 await mobile.setViewportSize({width:390,height:844});
 await mobile.goto(base+'/?debug');await mobile.waitForFunction(()=>!!window.__map);
 assert.equal(await mobile.locator('html').getAttribute('lang'),'en');
 await mobile.locator('.region-explore').click();
 await mobile.getByRole('button',{name:'한국어',exact:true}).click();
 await mobile.getByRole('button',{name:'English',exact:true}).click();
 await english(mobile);
 await mobile.keyboard.press('Escape');
 assert.ok(await mobile.locator('.maplibregl-ctrl-zoom-in').isVisible());
 const overlaps=await mobile.evaluate(()=>{
   const a=document.querySelector('.region-explore').getBoundingClientRect();
   return [...document.querySelectorAll('.maplibregl-ctrl button')].some(el=>{const b=el.getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;});
 });
 assert.equal(overlaps,false,'region/language menu covers map controls');
 await mobile.screenshot({path:'.tmp/shots/language/mobile.png'});
 assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');
 assert.deepEqual(errors,[]);
 console.log('PASS: English default, catalogues, live switching, map state, pages, persistence, mobile');
} finally {await browser.close();}

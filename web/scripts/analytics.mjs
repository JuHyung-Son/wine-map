// Exercise the production build through a local-only proxy. Never send GA hits or contact messages.
// CHROME=... node web/scripts/analytics.mjs [http://127.0.0.1:8090]
import assert from 'node:assert/strict';
import { launch } from './browser.mjs';
const local = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(local).hostname,'127.0.0.1');
const browser=await launch();
try {
for (const locale of ['ko','en']) {
 const context=await browser.newContext({viewport:locale==='ko'?{width:1360,height:860}:{width:390,height:844}});
 let contactStatus=503;
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if (u.hostname==='winegis.com') {
     if (u.pathname.startsWith('/ign/')) return route.fulfill({status:204,body:''});
     if (u.pathname==='/api/contact') return route.fulfill({status:contactStatus,contentType:'application/json',body:contactStatus===200?'{}':'{"error":"test failure"}'});
     const response=await context.request.fetch(local+u.pathname+u.search,{method:req.method()});
     return route.fulfill({response});
   }
   // No analytics, third party tiles, or other outbound traffic in this test.
   return route.fulfill({status:200,body:''});
 });
 const page=await context.newPage();
 await page.goto(`https://winegis.com/?lang=${locale}`);
 // The real storage key is read from the app; dismiss the guide if it is visible.
 const guide=page.locator('.coach');
 if(await guide.count()) {
   const skip=guide.locator('button').filter({hasText:/건너뛰기|Skip/});
   if(await skip.count()) await skip.click();
 }
 await page.locator('.search input').fill('Musigny');
 await page.waitForSelector('.search li');
 await page.waitForTimeout(1000);
 await page.locator('.search input').press('Enter');
 await page.waitForTimeout(400);
 let events=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'));
 assert.equal(events.filter(x=>x[1]==='search_results').length,1);
 assert.equal(events.filter(x=>x[1]==='search_result_select').length,1);
 const selected=events.find(x=>x[1]==='select_climat');
 assert.ok(selected,'climat selection must be emitted');
 assert.equal(selected[2].entry_point,'search');
 assert.equal(selected[2].region,'burgundy');
 assert.equal(selected[2].ui_language,locale);
 assert.ok(events.every(x=>!('search_term' in x[2])&&!('description' in x[2])));
 const search=events.find(x=>x[1]==='search_results');
 assert.ok(search[2].result_count>0);
 await page.locator('.search input').fill('zzzznotawinezzzz');
 await page.waitForTimeout(1400);
 events=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'));
 assert.ok(events.some(x=>x[1]==='search_results'&&x[2].result_count===0));
 await page.goto(`https://winegis.com/contact?lang=${locale}`);
 await page.locator('textarea').fill('Local analytics test, not sent');
 await page.locator('input[type=checkbox]').check();
 await page.locator('button[type=submit]').click();
 await page.waitForTimeout(300);
 events=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'));
 assert.equal(events.filter(x=>x[1]==='contact_error').length,1);
 assert.equal(events.filter(x=>x[1]==='contact_sent').length,0);
 contactStatus=200;
 await page.locator('button[type=submit]').click();
 await page.waitForTimeout(300);
 events=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'));
 assert.equal(events.filter(x=>x[1]==='contact_sent').length,1);
 console.log(locale, 'search, zero results, selection context, contact failure/success and privacy passed');
 await context.unrouteAll({behavior:'wait'});
 await context.close();
}
// Real local hostname never initializes analytics.
const page=await browser.newPage();
await page.goto(local);
assert.equal(await page.evaluate(()=>typeof window.gtag),'undefined');
console.log('local collection disabled; no real GA or contact writes');
} finally { await browser.close(); }

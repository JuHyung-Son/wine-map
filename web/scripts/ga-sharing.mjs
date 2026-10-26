// Exercise the production analytics gate against local assets, never production or GA.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2] ?? 'http://127.0.0.1:18094';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const browser=await launch();
const events=page=>page.evaluate(()=>window.dataLayer.filter(v=>v[0]==='event').map(v=>({name:v[1],...v[2]})));
const waitEvent=(page,name,result)=>page.waitForFunction(({name,result})=>window.dataLayer?.some(v=>v[0]==='event'&&v[1]===name&&v[2].result===result),{name,result},{timeout:45000});
try {
 const ctx=await browser.newContext({viewport:{width:1280,height:900}});
 // All requests for the production hostname are fulfilled by the LOCAL server.
 await ctx.route('https://winegis.com/**',async route=>{
   const url=new URL(route.request().url());
   const response=await route.fetch({url:base+url.pathname+url.search});
   await route.fulfill({response});
 });
 await ctx.route(/https:\/\/[^/]*(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//,route=>route.fulfill({status:200,contentType:'application/javascript',body:''}));
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copied=text;}},configurable:true}));
 const p=await ctx.newPage();
 await p.goto('https://winegis.com/?debug&lang=ko');
 await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
 await p.locator('.maplibregl-canvas').click({button:'right',position:{x:640,y:450}});
 await p.getByRole('menuitem',{name:'이 위치에 마커 추가'}).click();
 await p.locator('.annotation-marker').click();
 await p.getByLabel('제목 (선택)',{exact:true}).fill('PRIVATE_PIN_TITLE');
 await p.getByLabel('메모',{exact:true}).fill('PRIVATE_NOTE_TEXT');
 await p.locator('.annotation-panel').getByRole('button',{name:'저장',exact:true}).click();
 await waitEvent(p,'annotation_action','success');
 assert.ok((await events(p)).some(e=>e.name==='annotation_action'&&e.action==='create'&&e.pin_count_bucket==='1'));
 await p.getByRole('button',{name:'메모 옵션'}).click();await p.getByRole('menuitem',{name:'메모 수정'}).click();
 await p.getByLabel('메모',{exact:true}).fill('PRIVATE_NOTE_EDIT');
 await p.locator('.annotation-panel').getByRole('button',{name:'저장',exact:true}).click();
 assert.ok((await events(p)).some(e=>e.name==='annotation_action'&&e.action==='update'));
 await p.locator('.annotation-panel').getByRole('button',{name:'닫기',exact:true}).click();
 await p.locator('.layer-tile').click();
 await p.locator('.layer-checks label').filter({hasText:'포도밭 경계·위치'}).locator('input').uncheck();
 await p.locator('.layer-tile').click();
 assert.ok((await events(p)).some(e=>e.name==='layer_toggle'&&e.interaction_source==='user'));
 await p.locator('.maplibregl-ctrl-scene').click();
 await p.getByRole('button',{name:'링크 복사',exact:true}).click();
 await waitEvent(p,'share_copy','success');
 const link=await p.evaluate(()=>window.__copied);
 assert.match(link,/^https:\/\/winegis.com\/s\/[A-Za-z0-9_-]{16}$/);
 let data=await events(p);
 assert.equal(data.filter(e=>e.name==='share_create'&&e.result==='success').length,1);
 // Copy again reuses the immutable snapshot, without inflating create counts.
 await p.getByRole('button',{name:'링크 복사',exact:true}).click();
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('PRIVATE_FAILURE');}},configurable:true}));
 await p.getByRole('button',{name:'링크 복사',exact:true}).click();
 await waitEvent(p,'share_copy','error');
 assert.equal((await events(p)).filter(e=>e.name==='share_create'&&e.result==='success').length,1);
 await p.getByRole('button',{name:'장면 저장',exact:true}).click();
 const saved=await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1'));
 const r=await ctx.newPage();await r.goto(link+'?debug');
 await waitEvent(r,'share_open','success');await waitEvent(r,'shared_map_ready','success');
 await r.locator('.annotation-marker').click();
 assert.ok((await events(r)).some(e=>e.name==='annotation_action'&&e.action==='open'&&e.interaction_source==='shared_link'));
 assert.equal((await events(r)).filter(e=>e.name==='shared_map_ready').length,1);
 // Saved scene changes the default layer state; automatic restoration must be tagged.
 const restore=await ctx.newPage();await restore.goto('https://winegis.com/?debug&lang=ko');
 await restore.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
 assert.equal(await restore.evaluate(()=>localStorage.getItem('winegis.scenes.v1')),saved);
 await restore.locator('.search-bar > button').first().click();
 await restore.locator('.library-tabs button').filter({hasText:/^장면$/}).click();
 await restore.locator('.folder-open').first().click();await restore.locator('.library .scene-open').first().click();
 await waitEvent(restore,'scene_action','success');
 assert.ok((await events(restore)).some(e=>e.name==='layer_toggle'&&e.interaction_source==='saved_scene'&&e.layer==='vineyards'));
 // Read errors and creation errors are visible without leaking exception messages.
 const bad=await ctx.newPage();await bad.goto('https://winegis.com/s/AAAAAAAAAAAAAAAA');
 await waitEvent(bad,'share_open','error');
 await p.locator('.maplibregl-ctrl-scene').click();
 await p.route('**/api/shares',route=>route.fulfill({status:503,body:'PRIVATE_FAILURE'}));
 await p.getByRole('button',{name:'링크 복사',exact:true}).click();await waitEvent(p,'share_create','error');
 await p.locator('.scene-dialog').getByRole('button',{name:'닫기',exact:true}).click();
 await p.locator('.annotation-marker').click();await p.locator('.annotation-panel').getByRole('button',{name:'취소',exact:true}).click();await p.getByRole('button',{name:'메모 옵션'}).click();await p.getByRole('menuitem',{name:'삭제',exact:true}).click();
 assert.ok((await events(p)).some(e=>e.name==='annotation_action'&&e.action==='delete'&&e.result==='success'));
 for(const page of [p,r,restore,bad]) {
   const serialized=JSON.stringify(await page.evaluate(()=>window.dataLayer.map(v=>Array.from(v))));
   assert.ok(!serialized.includes('PRIVATE_'));
   assert.ok(!serialized.includes(new URL(link).pathname.slice(3)));
   assert.ok((await events(page)).every(e=>e.measurement_version==='3'));
 }
 console.log('PASS GA v3: pin CRUD, share create/copy/open/map-ready, failures, saved-scene source, privacy; no GA network traffic');
} finally {await browser.close();}

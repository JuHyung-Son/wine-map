// CHROME=... node web/scripts/scenes.mjs [base URL]; local snapshot writes only.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';if(!/^http:\/\/127\.0\.0\.1:/.test(base)) throw new Error('Local verification only');mkdirSync('.tmp/shots/scenes',{recursive:true});
const browser=await launch();
const idle=p=>p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
async function open(p){
 if(p.viewportSize().width<=720) await p.locator('.creation-toggle').click();
 await p.locator('.scene-ctrl button').click();await p.locator('.scene-dialog[open]').waitFor();
}
try {
 for(const mobile of [false,true]) {
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__sceneLink=text}},configurable:true}));
  const p=await ctx.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${base}/?debug&lang=${mobile?'en':'ko'}`);await idle(p);
  await p.locator('.layer-tile').click();await p.locator('.layer-group').first().locator('button').last().click();
  await p.locator('.layer-checks label').filter({hasText:/리외디 경계|Lieu-dit/}).locator('input').uncheck();await p.locator('.layer-tile').click();await idle(p);
  if(!mobile){await p.locator('input[type=search]').fill('romanee conti');await p.locator('#search-results button').first().click();await idle(p);}
  await p.evaluate(()=>window.__map.jumpTo({center:[4.955,47.18],zoom:13.4,bearing:18,pitch:35}));await idle(p);
  const original=await p.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom(),pitch:window.__map.getPitch(),bearing:window.__map.getBearing()}));
  await open(p);const box=await p.locator('.scene-dialog').boundingBox();await p.mouse.click(2,box.y>5?2:box.y+box.height+5);await p.locator('.scene-dialog').waitFor({state:'detached'});
  await open(p);await p.locator('#scene-name').fill('Private scene name');
  await p.locator('.scene-actions button').first().click();await p.waitForFunction(()=>window.__sceneLink);const link=await p.evaluate(()=>window.__sceneLink);assert.ok(link&&!link.includes('Private')&&!link.includes('debug'));
  assert.match(new URL(link).pathname,/^\/s\/[A-Za-z0-9_-]{16}$/);const snapshot=await (await p.request.get(base+'/api/shares/'+new URL(link).pathname.slice(3))).json();const url=new URL(base+'/'+snapshot.query), config=JSON.parse(url.searchParams.get('scene'));assert.equal(config.basemap,'atlas');assert.equal(config.layers.lieuxdits,false);assert.equal(url.searchParams.has('kind'),!mobile);
  await p.locator('.scene-actions .primary').click();await p.locator('.scene-dialog').waitFor({state:'detached'});
  await p.screenshot({path:`.tmp/shots/scenes/${mobile?'mobile-en':'desktop-ko'}.png`});
  await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').nth(1).click();await p.locator('.folder-open').first().click();await p.locator('.library .scene-open').filter({hasText:'Private scene name'}).waitFor();
  await p.reload();await idle(p);await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').filter({hasText:/^장면$|^Scenes$/}).click();await p.locator('.folder-open').first().click();
  const saved=p.locator('.library .scene-open').filter({hasText:'Private scene name'});assert.equal(await saved.count(),1);
  await saved.click();await p.waitForTimeout(1500);await idle(p);
  if(!mobile) await p.locator('.place h2').filter({hasText:'Romanée-Conti'}).waitFor();
  const restored=await p.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom(),pitch:window.__map.getPitch(),bearing:window.__map.getBearing()}));
  for(const k of ['zoom','pitch','bearing']) assert.ok(Math.abs(restored[k]-original[k])<.001,`${k} restored`);
  assert.ok(Math.abs(restored.center[0]-original.center[0])<.0001);
  // Fresh recipient defaults are not overwritten, even after a reload.
  const recipient=await browser.newContext();await recipient.addInitScript(()=>{if(!localStorage.getItem('seeded')){localStorage.setItem('winegis.basemap','satellite');localStorage.setItem('winegis.language','en');localStorage.setItem('seeded','1')}});
  const r=await recipient.newPage();await r.goto(link+'?debug');await idle(r);await r.reload();await idle(r);
  assert.equal(await r.locator('html').getAttribute('lang'),mobile?'en':'ko');
  assert.deepEqual(await r.evaluate(()=>[localStorage.getItem('winegis.basemap'),localStorage.getItem('winegis.language')]),['satellite','en']);
  await r.locator('.layer-tile').click();assert.equal(await r.locator('.layer-group').first().locator('button').last().getAttribute('aria-checked'),'true');assert.equal(await r.locator('.layer-checks label').filter({hasText:/리외디 경계|Lieu-dit/}).locator('input').isChecked(),false);
  await recipient.close();
  await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').filter({hasText:/^장면$|^Scenes$/}).click();await p.locator('.scene-row button[aria-expanded]').click();await p.locator('.library button[aria-label^="장면 삭제"],.library button[aria-label^="Delete scene"]').click();assert.equal(await p.locator('.library .scene-open').count(),0);await p.reload();assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('winegis.scenes.v1')).saved.length),0);
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS scene roundtrip',mobile?'mobile en':'desktop ko');
 }
 { const p=await browser.newPage();const u=new URL(base);u.searchParams.set('debug','');u.searchParams.set('lang','ko');u.searchParams.set('view','4.955,47.18,13.4,25,45');u.searchParams.set('terrain','1');u.searchParams.set('scene',JSON.stringify({v:1,region:'burgundy',basemap:'atlas',analysis:'aspect',layers:{grades:false,lieuxdits:false,soil:false,soilOpacity:.4,hydro:true,domaines:false}}));await p.goto(u.href);await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});const state=await p.evaluate(()=>({terrain:window.__map.getTerrain(),pitch:window.__map.getPitch(),bearing:window.__map.getBearing()}));assert.ok(state.terrain);assert.ok(Math.abs(state.pitch-45)<.001);assert.ok(Math.abs(state.bearing-25)<.001);await p.locator('.layer-tile').click();assert.equal(await p.locator('.layer-group[aria-label="지형 분석"] button[aria-checked=true]').innerText(),'향');assert.equal(await p.locator('.layer-checks input').first().isChecked(),false);console.log('PASS 3D, analysis, layers and camera restored');await p.close(); }
 const p=await browser.newPage();await p.goto(`${base}/?debug&scene=broken&lang=ko`);await p.getByRole('alert').filter({hasText:'장면 링크가 올바르지'}).waitFor();await idle(p);
 await p.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied')}},configurable:true});const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='winegis.scenes.v1')throw Error('quota');return set.call(this,k,v)}});
 await open(p);await p.locator('.scene-actions button').first().click();assert.ok(await p.locator('.scene-body input[readonly]').inputValue());await p.locator('.scene-actions .primary').click();await p.locator('.scene-dialog [role=status]').filter({hasText:'장면을 저장하거나 삭제하지 못했습니다'}).waitFor();assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1')),null);await p.close();console.log('PASS malformed link, clipboard fallback, storage failure');
} finally {await browser.close();}

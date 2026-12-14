// CHROME=... node web/scripts/scene-folders.mjs [baseURL]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const b=await launch();mkdirSync('.tmp/shots/scene-folders',{recursive:true});
const idle=p=>p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
try{
 for(const lang of ['ko','en']){
 const ctx=await b.newContext({viewport:lang==='ko'?{width:1280,height:900}:{width:390,height:844}});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?debug&lang='+lang);await idle(p);
 // Seed the old array schema; migration must retain the actual camera.
 await p.evaluate(()=>{
 const q=new URLSearchParams({lang:'ko',view:'4.955,47.18,13.4,18,35',scene:JSON.stringify({v:1,region:'burgundy',basemap:'satellite',analysis:'none',layers:{grades:true,lieuxdits:true,soil:false,soilOpacity:.6,hydro:false,domaines:false}})});
 localStorage.setItem('winegis.scenes.v1',JSON.stringify([{id:'legacy',name:'Legacy view',query:'?'+q}]));
 });await p.reload();await idle(p);
 const library=async()=>{await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').nth(1).click();};
 await library();
 assert.equal(await p.locator('.folder-open').count(),1);
 await p.locator('.folder-open').first().click();
 assert.equal(await p.locator('.library .scene-open').innerText(),'Legacy view');
 await p.locator('.folder-back').click();
 for(const name of ['Video','Later']){
 await p.locator('.folder-heading button').click();await p.locator('#folder-name').fill(name);await p.locator('.folder-dialog button.primary').click();
 }
 const data=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('winegis.scenes.v1')));
 assert.equal((await data()).v,2);assert.equal((await data()).saved[0].id,'legacy');
 await p.locator('.folder-open').first().click();
 await p.locator('.scene-row button[aria-expanded]').click();await p.locator('.scene-menu button').first().click();
 const video=(await data()).folders.find(f=>f.name==='Video').id;
 await p.locator('#scene-target').selectOption(video);await p.locator('.folder-dialog button.primary').click();
 assert.equal(await p.locator('.library .scene-open').count(),0);assert.equal((await data()).saved[0].folderId,video);
 await p.locator('.folder-back').click();await p.locator('.folder-open').filter({hasText:'Video'}).click();
 await p.locator('.folder-heading button[aria-expanded]').click();await p.locator('.scene-menu button').first().click();
 await p.locator('#folder-name').fill('Video renamed');await p.locator('.folder-dialog button.primary').click();
 await p.locator('.scene-row button[aria-expanded]').click();await p.locator('.scene-menu button').nth(1).click();
 await p.locator('#folder-name').fill('Renamed scene');await p.locator('.folder-dialog button.primary').click();
 await p.screenshot({path:'.tmp/shots/scene-folders/'+lang+'.png'});
 // Save current view straight into the open folder.
 await p.locator('.drawer-head button').click();
 if(p.viewportSize().width<=720) await p.locator('.creation-toggle').click();
 await p.locator('.scene-ctrl button').click();await p.locator('#scene-folder').waitFor();assert.equal(await p.locator('#scene-folder').inputValue(),video);
 await p.locator('#scene-name').fill('New view');await p.locator('.scene-actions .primary').click();await p.locator('.scene-dialog').waitFor({state:'detached'});
 assert.equal((await data()).saved.length,2);
 await p.locator('.search-bar > button').first().click();
 assert.equal(await p.locator('.library .scene-open').count(),2);
 // Cancellation and failed storage must preserve folder and scenes.
 const deletion=async()=>{await p.locator('.folder-heading button[aria-expanded]').click();await p.locator('.scene-menu button').last().click();await p.locator('.folder-dialog[open]').waitFor();};
 await deletion();assert.match(await p.locator('.folder-dialog').innerText(),/2/);
 await p.locator('.folder-dialog .scene-actions button').first().click();assert.equal((await data()).saved.length,2);
 await p.evaluate(()=>{window.__originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='winegis.scenes.v1')throw Error('quota');return window.__originalSet.call(this,k,v)}});
 await deletion();await p.locator('.folder-dialog button.danger').click();await p.locator('.folder-dialog [role=alert]').waitFor();assert.equal((await data()).saved.length,2);
 await p.evaluate(()=>{Storage.prototype.setItem=window.__originalSet});await p.locator('.folder-dialog button.danger').click();
 assert.equal((await data()).saved.length,0);assert.equal((await data()).folders.length,1);assert.equal((await data()).folders[0].name,'Later');
 await p.reload();await idle(p);await library();assert.equal(await p.locator('.folder-open').count(),2);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS folders migration, move, rename, save, delete/cancel/failure, reload',lang);
 }
}finally{await b.close()}

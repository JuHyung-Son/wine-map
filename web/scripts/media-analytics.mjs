// Real UI + local-only production-origin proxy; Google traffic is always intercepted.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const local=process.argv[2]??'http://127.0.0.1:8090';
assert.equal(new URL(local).hostname,'127.0.0.1');
const browser=await launch();
const events=p=>p.evaluate(()=>window.dataLayer.map(x=>Array.from(x)).filter(x=>x[0]==='event'));
const waitEvent=(p,name,params)=>p.waitForFunction(({name,params})=>window.dataLayer.map(x=>Array.from(x)).some(x=>x[0]==='event'&&x[1]===name&&Object.entries(params).every(([k,v])=>x[2][k]===v)),{name,params},{timeout:90000});
try {
 for(const mobile of [false,true]) {
  const lang=mobile?'en':'ko';
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:900},...(mobile?{hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'}:{})});
  await context.addInitScript(()=>{
   window.__shareResult='success';window.__clipboardFails=false;window.__storageFails=false;
   navigator.canShare=()=>true;
   navigator.share=async()=>{if(window.__shareResult!=='success')throw new DOMException('private@example.com',window.__shareResult==='cancel'?'AbortError':'NotAllowedError');};
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{if(window.__clipboardFails)throw new Error('private@example.com');}},configurable:true});
   const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__storageFails&&k==='winegis.scenes.v1')throw new Error('private@example.com');return original.call(this,k,v);};
  });
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname==='winegis.com')return route.fulfill({response:await context.request.fetch(local+u.pathname+u.search)});
   return route.fulfill({status:200,contentType:'application/javascript',body:''});
  });
  const p=await context.newPage();const errors=[];let downloads=0;
  p.on('pageerror',e=>errors.push(e.message));p.on('download',()=>downloads++);
  await p.goto(`https://winegis.com/?debug&lang=${lang}&token=private@example.com`);
  await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
  if(mobile) await p.locator('.creation-toggle').click();
  await p.locator('.export-ctrl button').click();
  await waitEvent(p,'media_open',{media_type:'image'});
  if(mobile) {
   const share=p.locator('.map-export .media-save button');await share.click();
   await waitEvent(p,'media_export',{media_type:'image',action:'export',result:'share_resolved'});
   await p.evaluate(()=>window.__shareResult='cancel');await share.click();
   await waitEvent(p,'media_export',{media_type:'image',result:'cancelled'});
   await p.evaluate(()=>window.__shareResult='error');await share.click();
   await waitEvent(p,'media_export',{media_type:'image',error_code:'share_failed'});
   assert.equal(downloads,0);
  }else{
   const d=p.waitForEvent('download');await p.locator('.map-export footer > button').click();await d;
   await waitEvent(p,'media_export',{media_type:'image',result:'generated'});
   await waitEvent(p,'media_export',{media_type:'image',result:'download_requested'});
   await p.evaluate(()=>{window.__toBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(callback){callback(null);};});
   await p.locator('.map-export footer > button').click();
   await waitEvent(p,'media_export',{media_type:'image',error_code:'image_encode_failed'});
   assert.equal(downloads,1);await p.evaluate(()=>HTMLCanvasElement.prototype.toBlob=window.__toBlob);
  }
  await p.locator('.map-export header button').click();
  if(mobile) await p.locator('.creation-toggle').click();
  await p.locator('.scene-ctrl button').click();await p.locator('#scene-name').fill('private@example.com');
  await p.locator('.scene-actions button').first().click();await waitEvent(p,'scene_action',{action:'share',result:'success'});
  await p.evaluate(()=>window.__clipboardFails=true);await p.locator('.scene-actions button').first().click();
  await waitEvent(p,'scene_action',{action:'share',result:'error',error_code:'clipboard_failed'});
  await p.evaluate(()=>window.__storageFails=true);await p.locator('.scene-actions .primary').click();
  await waitEvent(p,'scene_action',{action:'save',result:'error',error_code:'storage_failed'});
  await p.evaluate(()=>window.__storageFails=false);await p.locator('.scene-actions .primary').click();
  await waitEvent(p,'scene_action',{action:'save',result:'success'});
  if(mobile) await p.locator('.creation-toggle').click();
  await p.locator('.scene-ctrl button').click();await p.locator('.scene-dialog footer button').click();
  await p.locator('.folder-open').first().click();await p.locator('.scene-open').click();
  await waitEvent(p,'scene_action',{action:'load',result:'requested'});
  await p.waitForFunction(()=>window.__map.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
  if(mobile) await p.locator('.creation-toggle').click();
  await p.locator('.film-ctrl button').click();await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:90000});
  await waitEvent(p,'media_open',{media_type:'video'});
  const seconds=p.getByRole('spinbutton',{name:lang==='ko'?'장면 유지 시간':'Hold time',exact:true});
  await seconds.fill('0.3');await seconds.press('Tab');
  if(mobile){await p.evaluate(()=>window.__shareResult='success');await p.locator('.film-export').click();await p.locator('.filming-ui .media-save button').click();await waitEvent(p,'media_export',{media_type:'video',action:'export',result:'share_resolved'});assert.equal(downloads,0);}
  else{const d=p.waitForEvent('download',{timeout:90000});await p.locator('.film-export').click();await d;await waitEvent(p,'media_export',{media_type:'video',result:'download_requested'});}
  await waitEvent(p,'media_export',{media_type:'video',action:'generate',result:'generated'});
  await seconds.fill('5');await seconds.press('Tab');await p.locator('.film-export').click();
  await p.waitForFunction(()=>document.querySelector('.film-export')?.textContent.includes('취소')||document.querySelector('.film-export')?.textContent.includes('Cancel'),null,{timeout:90000});
  await p.locator('.film-export').click();await waitEvent(p,'media_export',{media_type:'video',result:'cancelled'});
  await p.evaluate(()=>{window.__recorderStart=MediaRecorder.prototype.start;MediaRecorder.prototype.start=function(){throw new Error('private@example.com');};});
  await p.locator('.film-export').click();await waitEvent(p,'media_export',{media_type:'video',result:'error',error_code:'video_encode_failed'});
  await p.evaluate(()=>MediaRecorder.prototype.start=window.__recorderStart);
  let e=await events(p);assert.equal(e.filter(x=>x[1]==='media_open'&&x[2].media_type==='video').length,1);
  assert.equal(e.filter(x=>x[1]==='media_export'&&x[2].media_type==='video'&&x[2].result==='generated').length,1);
  assert.equal(e.filter(x=>x[1]==='media_export'&&x[2].media_type==='video'&&x[2].result==='cancelled').length,1);
  assert.equal(e.filter(x=>x[1]==='media_export'&&x[2].media_type==='video'&&x[2].error_code==='video_encode_failed').length,1);
  assert.doesNotMatch(JSON.stringify(e),/private@example|scene_name|folder_name|file_name|saved_to_photos|coordinates/);
  assert.deepEqual(errors,[]);
  await p.goto(`https://winegis.com/?guide=1&lang=${lang}`);await p.locator(mobile?'.creation-toggle':'.film-ctrl button').waitFor();
  await p.locator('.coach-actions .primary').click();
  for(let i=1;i<=10;i++)await p.locator('.coach-actions .primary').click();
  e=await events(p);for(const step of ['image','scenes','video'])assert.equal(e.filter(x=>x[1]==='guide_step'&&x[2].guide_step===step).length,1);
  assert.ok(e.some(x=>x[1]==='guide_close'&&x[2].guide_step==='help'&&x[2].result==='completed'));
  await context.unrouteAll({behavior:'wait'});await context.close();console.log('PASS media/scene/guide events, real generation, cancellation/failure, privacy',lang,mobile?'mobile':'desktop');
 }
 const p=await browser.newPage();await p.goto(local);assert.equal(await p.evaluate(()=>typeof window.gtag),'undefined');await p.close();
 console.log('PASS local GA disabled; all Google traffic intercepted');
}finally{await browser.close();}

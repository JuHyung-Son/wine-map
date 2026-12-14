// Verify mobile share-only UI and cancellation/retry without claiming OS Photos integration.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const b=await launch();
try {
 const p=await b.newPage({viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)',hasTouch:true});
 await p.addInitScript(()=>{
  window.__shares=[];
  navigator.canShare=()=>true;
  navigator.share=async({files})=>{window.__shares.push({type:files[0].type,size:files[0].size});throw new DOMException('Cancelled','AbortError');};
 });
 let downloads=0;p.on('download',()=>downloads++);
 await p.goto('http://127.0.0.1:8090/?debug&lang=ko');
 await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
 await p.locator('.creation-toggle').click();
 await p.locator('.export-ctrl button').click();
 const share=p.getByRole('button',{name:'사진 앱에 저장',exact:true});
 await share.click();await share.click();
 assert.equal(await p.locator('.media-save button').count(),1);
 assert.equal(await p.evaluate(()=>window.__shares[0].type),'image/png');
 await p.locator('.map-export header button').click();
 await p.locator('.creation-toggle').click();
 await p.locator('.film-ctrl button').click();
 await p.getByRole('button',{name:'영상 만들기',exact:true}).click();
 await share.waitFor({timeout:90000});await share.click();await share.click();
 assert.equal(await p.locator('.film-export').count(),1);
 assert.equal(await p.evaluate(()=>window.__shares[2].type),'video/mp4');
 assert.ok(await p.evaluate(()=>window.__shares.every(s=>s.size>1000)));
 assert.equal(downloads,0);
 await p.evaluate(()=>navigator.canShare=()=>false);
 await p.getByRole('checkbox',{name:'출처 표시',exact:true}).check();
 await p.getByRole('button',{name:'영상 만들기',exact:true}).click();
 await share.waitFor({timeout:90000});assert.equal(await share.isDisabled(),true);
 assert.equal(downloads,0);
 console.log('PASS mobile PNG/MP4 share-only, cancel/retry, changed output invalidation, unsupported disabled, no downloads');
} finally {await b.close();}

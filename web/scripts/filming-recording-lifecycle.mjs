// Real encoder lifecycle: cancel, startup failure, runtime failure, successful retry.
import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const b=await launch();const dir='.tmp/shots/filming-lifecycle';mkdirSync(dir,{recursive:true});
try{
 const p=await b.newPage({viewport:{width:1400,height:940},deviceScaleFactor:2});let downloads=0;p.on('download',()=>downloads++);
 await p.addInitScript(()=>{
  window.__streams=[];const capture=HTMLCanvasElement.prototype.captureStream;
  HTMLCanvasElement.prototype.captureStream=function(...args){const stream=capture.apply(this,args);window.__streams.push(stream);return stream;};
  const Recorder=MediaRecorder;window.MediaRecorder=class extends Recorder{constructor(...args){if(window.__failStart)throw Error('injected encoder start failure');super(...args);window.__recorder=this;}};
 });
 await p.goto('http://127.0.0.1:8090/?debug&lang=ko');
 await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
 await p.locator('.film-ctrl button').click();await p.waitForSelector('.filming-ui[data-status=ready]');
 const ratio=await p.evaluate(()=>window.__map.getPixelRatio());
 const clean=async()=>{await p.waitForFunction(()=>window.__streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')));assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),ratio);assert.equal(downloads,0);};
 const start=async()=>{await p.locator('.film-export').click();await p.getByRole('button',{name:'영상 생성 취소',exact:true}).waitFor();};
 await start();await p.getByRole('button',{name:'영상 생성 취소',exact:true}).click();await clean();
 await p.evaluate(()=>window.__failStart=true);await p.locator('.film-export').click();await p.getByText('이 브라우저에서 영상을 저장하지 못했습니다.',{exact:false}).waitFor();await clean();
 await p.evaluate(()=>window.__failStart=false);await start();await p.evaluate(()=>window.__recorder.dispatchEvent(new Event('error')));await p.waitForSelector('.filming-ui[data-status=error]');await clean();
 const download=p.waitForEvent('download',{timeout:90000});await start();await (await download).saveAs(dir+'/retry.mp4');assert.equal(downloads,1);
 await p.waitForFunction(()=>window.__streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')));assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),ratio);
 console.log('PASS cancel/start failure/runtime failure/retry: tracks stopped, pixel ratio restored, no partial download');
}finally{await b.close();}

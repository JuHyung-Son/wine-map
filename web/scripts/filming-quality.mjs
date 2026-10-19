// Capture the same static view before recording, before encoding, and in the downloaded MP4.
import {launch} from './browser.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const dir=process.env.QUALITY_DIR??'.tmp/shots/filming-quality';mkdirSync(dir,{recursive:true});
const b=await launch();let memoryTimer;
try {
 const p=await b.newPage({viewport:process.env.QUALITY_4K?{width:2400,height:1600}:{width:1800,height:1200},deviceScaleFactor:2});
 await p.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.captureStream;
  HTMLCanvasElement.prototype.captureStream=function(...args){window.__encodingPNG=this.toDataURL();window.__encodingSize=[this.width,this.height];return original.apply(this,args);};
 });
 await p.goto('http://127.0.0.1:8090/?debug&lang=ko&view=4.872615,47.075313,15.158075,-70.490603,54.223541&terrain=1');
 await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
 await p.evaluate(()=>window.__map.jumpTo({center:[4.872615,47.075313],zoom:15.158075,bearing:-70.490603,pitch:54.223541}));
 await p.waitForFunction(()=>window.__map.loaded()&&window.__map.areTilesLoaded(),null,{timeout:90000});
 await p.locator('.film-ctrl button').click();
 await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:90000});
 await p.getByRole('button',{name:'16:9',exact:true}).click();

 if(process.env.QUALITY_ROTATE)await p.getByRole('button',{name:'계속 회전',exact:true}).click();
 if(process.env.QUALITY_SECONDS){await p.getByRole('spinbutton',{name:'장면 유지 시간',exact:true}).fill(process.env.QUALITY_SECONDS);await p.getByRole('spinbutton',{name:'장면 유지 시간',exact:true}).press('Tab');}
 if(process.env.QUALITY_TRANSITION){
  await p.getByRole('spinbutton',{name:'장면 유지 시간',exact:true}).fill('1');await p.getByRole('spinbutton',{name:'장면 유지 시간',exact:true}).press('Tab');
  await p.evaluate(()=>window.__map.jumpTo({center:[4.86,47.12],zoom:10,bearing:0,pitch:0}));
  await p.locator('.film-strip-actions button').first().click();await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:90000});
 }
 const before=await p.evaluate(async()=>{
  const m=window.__map;await new Promise(r=>{m.once('render',r);m.triggerRepaint();});
  return {png:m.getCanvas().toDataURL(),size:[m.getCanvas().width,m.getCanvas().height],ratio:m.getPixelRatio(),crop:(()=>{const c=document.querySelector('.film-crop').getBoundingClientRect(),s=m.getCanvas().getBoundingClientRect();return{x:c.x-s.x,y:c.y-s.y,w:c.width,h:c.height};})()};
 });
 writeFileSync(dir+'/web.png',Buffer.from(before.png.split(',')[1],'base64'));
 const download=p.waitForEvent('download',{timeout:240000});await p.locator('.film-export').click();
 const samples=[];
 const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');
 const browserCDP=await b.newBrowserCDPSession();
 memoryTimer=setInterval(async()=>{try{
  const {metrics}=await cdp.send('Performance.getMetrics');
  const {processInfo}=await browserCDP.send('SystemInfo.getProcessInfo');
  const rss=execFileSync('ps',['-p',processInfo.map(x=>x.id).join(','),'-o','rss='],{encoding:'utf8'}).trim().split(/\s+/).reduce((n,x)=>n+Number(x),0)*1024;
  samples.push({heap:metrics.find(m=>m.name==='JSHeapUsedSize').value,processRSS:rss});
 }catch{}},2000);
 const d=await download;clearInterval(memoryTimer);if(Number(process.env.QUALITY_SECONDS)>=10)assert.ok(samples.length>=2,'memory samples collected');writeFileSync(dir+'/js-heap.json',JSON.stringify(samples));await d.saveAs(dir+'/download.mp4');
 const encoded=await p.evaluate(()=>({png:window.__encodingPNG,size:window.__encodingSize}));
 assert.ok(encoded.png);
 assert.deepEqual(encoded.size,process.env.QUALITY_4K?[3840,2160]:[2704,1522],'retain native Retina crop pixels, not a 1080p downgrade');
 assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),before.ratio,'restore display ratio after download');writeFileSync(dir+'/pre-encode.png',Buffer.from(encoded.png.split(',')[1],'base64'));
 const media=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,profile:format=duration','-of','json',dir+'/download.mp4'],{encoding:'utf8'}));
 const probe=media.streams[0];
 if(process.env.QUALITY_TRANSITION)assert.ok(Math.abs(Number(media.format.duration)-9)<0.2,'tile-settling wait must not extend the movie');
 assert.equal(probe.codec_name,'h264');assert.deepEqual([probe.width,probe.height],encoded.size);
 execFileSync('ffmpeg',['-y','-v','error','-ss','2','-i',dir+'/download.mp4','-frames:v','1',dir+'/mp4.png']);
 delete before.png;delete encoded.png;writeFileSync(dir+'/sizes.json',JSON.stringify({before,encoded},null,2));console.log({before,encoded});
}finally{clearInterval(memoryTimer);await b.close();}

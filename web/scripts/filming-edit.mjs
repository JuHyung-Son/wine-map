import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
const b=await launch();mkdirSync('.tmp/shots/filming',{recursive:true});
try {
 const p=await b.newPage({viewport:{width:1400,height:940}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:8090/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
 await p.evaluate(()=>{
 const q=view=>'?'+new URLSearchParams({lang:'ko',view,scene:JSON.stringify({v:1,region:'burgundy',basemap:'satellite',analysis:'none',layers:{grades:true,lieuxdits:true,soil:false,soilOpacity:.6,hydro:false,domaines:false}})});
 const config={move:1,duration:2,unlimited:false,rotate:true,speed:10,direction:1};
 localStorage.setItem('winegis.scenes.v1',JSON.stringify({v:2,folders:[{id:'film',name:'Film',film:{ratio:'16:9',shots:{a:config,b:config}}}],saved:[{id:'a',name:'View A',query:q('4.955,47.18,13.4,0,0'),folderId:'film'},{id:'b',name:'View B',query:q('4.956,47.181,13.4,0,0'),folderId:'film'}],lastFolder:'film'}));
 });
 await p.reload();await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:90000});
 await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').nth(1).click();await p.locator('.folder-open').filter({hasText:'Film'}).click();
 const timeOrigin=await p.evaluate(()=>performance.timeOrigin);
 await p.locator('.scene-open').first().click();await p.waitForTimeout(1800);assert.equal(await p.evaluate(()=>performance.timeOrigin),timeOrigin);
 await p.locator('.search-bar > button').first().click();assert.equal(await p.locator('.folder-heading').innerText().then(t=>t.includes('Film')),true);
 await p.locator('.folder-film').click();await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
 const originalRatio=await p.evaluate(()=>window.__map.getPixelRatio());
 const originalLibrary=await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1'));
 const crop=()=>p.locator('.film-crop').boundingBox();const initial=await crop();
 const handle=await p.locator('.film-frame-move').boundingBox();await p.mouse.move(handle.x+20,handle.y+20);await p.mouse.down();await p.mouse.move(handle.x+45,handle.y+40,{steps:4});await p.mouse.up();
 assert.ok((await crop()).x>initial.x);assert.ok((await crop()).y>initial.y);
 const beforeResize=await crop(),resize=await p.locator('.film-frame-resize').boundingBox();await p.mouse.move(resize.x+8,resize.y+8);await p.mouse.down();await p.mouse.move(resize.x-85,resize.y-40,{steps:4});await p.mouse.up();assert.ok((await crop()).width<beforeResize.width);
 await p.getByRole('button',{name:'현재 화면',exact:true}).click();assert.equal((await crop()).width,(await p.locator('.maplibregl-canvas').boundingBox()).width);
 await p.getByRole('button',{name:'자유',exact:true}).click();
 await p.getByRole('spinbutton',{name:'촬영 영역 가로',exact:true}).fill('700');await p.getByRole('spinbutton',{name:'촬영 영역 가로',exact:true}).press('Tab');assert.equal(Math.round((await crop()).width),700);
 await p.getByRole('spinbutton',{name:'촬영 영역 세로',exact:true}).fill('410');await p.getByRole('spinbutton',{name:'촬영 영역 세로',exact:true}).press('Tab');assert.equal(Math.round((await crop()).height),410);
 await p.getByLabel('출처 표시',{exact:true}).uncheck();assert.equal(await p.locator('.film-credits').count(),0);
 assert.equal(await p.getByRole('button',{name:'촬영 영역 표시',exact:true}).count(),0);
 await p.locator('.film-strip li').first().dragTo(p.locator('.film-strip li').nth(1));
 await p.waitForFunction(()=>document.querySelector('.film-strip li')?.textContent.includes('View B'));
 await p.locator('.film-scene-pick').first().click();await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
 const dl=p.waitForEvent('download',{timeout:60000});await p.getByRole('button',{name:'MP4 저장',exact:true}).click();
 await p.waitForSelector('.filming-ui[data-status=playing]');await p.waitForTimeout(500);assert.ok(Number(await p.locator('progress').getAttribute('value'))>0);
 const download=await dl;const path='.tmp/shots/filming/'+download.suggestedFilename();await download.saveAs(path);assert.ok(readFileSync(path).length>10000);
 const data=readFileSync(path).toString('base64');
 const decoded=await p.evaluate(async data=>{const v=document.createElement('video');v.src='data:video/mp4;base64,'+data;await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=no;});v.currentTime=.1;await new Promise((ok,no)=>{v.onseeked=ok;v.onerror=no;});const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const ctx=c.getContext('2d');ctx.drawImage(v,0,0);const pixels=ctx.getImageData(0,0,c.width,c.height).data;let colors=new Set();for(let i=0;i<pixels.length;i+=400)colors.add(pixels[i]+','+pixels[i+1]+','+pixels[i+2]);const first=ctx.getImageData(0,0,c.width,c.height).data.slice();v.currentTime=1;await new Promise((ok,no)=>{v.onseeked=ok;v.onerror=no;});ctx.drawImage(v,0,0);const later=ctx.getImageData(0,0,c.width,c.height).data;let different=0;for(let i=0;i<first.length;i+=400)if(first[i]!==later[i])different++;return {width:v.videoWidth,height:v.videoHeight,colors:colors.size,different};},data);
 console.log('decoded',decoded);assert.equal(decoded.width,1844);assert.equal(decoded.height,1080);assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),originalRatio);assert.ok(decoded.colors>20,'video contains map pixels, not a blank frame');assert.ok(decoded.different>20,'video contains moving frames');
 assert.equal(await p.locator('.film-dirty button').isEnabled(),false,'playback motion is not an unsaved user edit');
 let unexpectedDownload=false;p.on('download',()=>{unexpectedDownload=true;});await p.getByRole('button',{name:'MP4 저장',exact:true}).click();await p.getByRole('button',{name:'영상 생성 취소',exact:true}).waitFor();await p.getByRole('button',{name:'영상 생성 취소',exact:true}).click();await p.waitForTimeout(500);assert.equal(unexpectedDownload,false);assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),originalRatio);
 for(const [ratio,expected] of [['16:9',[1920,1080]],['9:16',[1080,1920]]]){
  await p.locator('.film-scene-pick').first().click();
  await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
  await p.getByRole('button',{name:ratio,exact:true}).click();
  const pending=p.waitForEvent('download',{timeout:90000});
  await p.getByRole('button',{name:'MP4 저장',exact:true}).click();
  await p.waitForTimeout(1000);
  if(await p.locator('.film-message').count())console.log('export message',ratio,await p.locator('.film-message').innerText());
  const result=await pending, file='.tmp/shots/filming/hd-'+ratio.replace(':','-')+'.mp4';
  await result.saveAs(file);
  const dimensions=await p.evaluate(async data=>{
   const v=document.createElement('video');v.src='data:video/mp4;base64,'+data;
   await new Promise((ok,no)=>{v.onloadedmetadata=ok;v.onerror=no;});
   return [v.videoWidth,v.videoHeight];
  },readFileSync(file).toString('base64'));
  assert.deepEqual(dimensions,expected);
  assert.equal(await p.evaluate(()=>window.__map.getPixelRatio()),originalRatio);
  console.log('PASS full-HD download and pixel ratio restoration',ratio,dimensions,file);
 }
 await p.screenshot({path:'.tmp/shots/filming/refined.png'});
 await p.locator('.film-delete').first().click();assert.equal(await p.locator('.film-strip li').count(),1);
 await p.locator('.film-delete').first().click();assert.equal(await p.locator('.film-strip li').count(),0);
 assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1')),originalLibrary);
 assert.deepEqual(errors,[]);console.log('PASS SPA navigation retention, crop drag/resize/remove, scene drag/delete, progress, actual decoded video',decoded,path);
}finally{await b.close();}

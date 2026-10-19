// Local filming acceptance checks.
import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const b=await launch(),base=process.argv[2]??'http://127.0.0.1:8090';
mkdirSync('.tmp/shots/filming',{recursive:true});
const ready=p=>p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
const bearing=p=>p.evaluate(()=>window.__map.getBearing());
const cam=p=>p.evaluate(()=>{const m=window.__map;return [m.getCenter().lng,m.getCenter().lat,m.getZoom(),m.getBearing(),m.getPitch()]});
try{
for(const mobile of [false,true]){
 const ctx=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1400,height:940}});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/?debug&lang='+ (mobile?'en':'ko'));await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:60000});
 await p.evaluate((mobile)=>{
  const q=(view)=>'?'+new URLSearchParams({lang:mobile?'en':'ko',view,scene:JSON.stringify({v:1,region:'burgundy',basemap:'satellite',analysis:'none',layers:{grades:true,lieuxdits:true,soil:false,soilOpacity:.6,hydro:false,domaines:false}})});
  localStorage.setItem('winegis.scenes.v1',JSON.stringify({v:2,folders:[{id:'film',name:'Film',film:{ratio:'9:16',countdown:true,shots:{a:{move:1,duration:3,unlimited:true,rotate:true,speed:30,direction:1},b:{move:1,duration:1,unlimited:false,rotate:false,speed:6,direction:1}}}}],saved:[{id:'a',name:'View A',query:q('4.955,47.18,13.4,350,0'),folderId:'film'},{id:'b',name:'View B',query:q('4.956,47.181,13.4,0,0'),folderId:'film'}],lastFolder:'film'}));
 },mobile);
 await p.reload();await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:60000});
 const original=await cam(p),originalPrefs=await p.evaluate(()=>[localStorage.getItem('winegis.basemap'),localStorage.getItem('winegis.language')]);
 const open=async()=>{
 const image=await p.locator('.export-ctrl').boundingBox(),film=await p.locator('.film-ctrl').boundingBox(),profile=await p.locator('.profile-ctrl').boundingBox();
 assert.ok(image&&film&&profile);assert.ok(image.y+image.height<=film.y&&film.y+film.height<=profile.y,'film shortcut sits between export and profile');
 assert.equal(await p.locator('.film-ctrl button').getAttribute('aria-label'),mobile?'Film scenes':'촬영하기');
 await p.locator('.film-ctrl button').click();assert.equal(await p.locator('.library-tabs button').nth(1).getAttribute('aria-pressed'),'true');await p.locator('.folder-open').filter({hasText:'Film'}).click();await p.locator('.folder-film').click();await ready(p);};
 await open();
 assert.equal(await p.locator('.film-transport .film-export').count(),0);
 assert.equal(await p.locator('.film-grip').count(),2);
 await p.getByRole('button',{name:mobile?'Free':'자유',exact:true}).click();
 await p.getByRole('spinbutton',{name:mobile?'Capture width':'촬영 영역 가로',exact:true}).fill('240');
 await p.getByRole('spinbutton',{name:mobile?'Capture height':'촬영 영역 세로',exact:true}).fill('180');
 assert.equal(Math.round((await p.locator('.film-crop').boundingBox()).width),240);
 assert.equal(Math.round((await p.locator('.film-crop').boundingBox()).height),180);
 await p.getByRole('button',{name:mobile?'Current view':'현재 화면',exact:true}).click();
 assert.equal(Math.round((await p.locator('.film-crop').boundingBox()).width),mobile?390:1400);
 await p.getByRole('button',{name:'9:16',exact:true}).click();
 await p.screenshot({path:'.tmp/shots/filming/editor-'+(mobile?'mobile-en':'desktop-ko')+'.png'});
 const crop=await p.locator('.film-crop').boundingBox(),canvas=await p.locator('.maplibregl-canvas').boundingBox();
 assert.ok(Math.abs(crop.width/crop.height-9/16)<.01);assert.equal(canvas.width,mobile?390:1400);
 const raw=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('winegis.scenes.v1')));
 // Edit -> persists; ready must still run countdown, not resume immediately.
 await p.locator('.film-panel input[type=range]').fill('29');
 assert.equal((await raw()).folders[0].film.shots.a.speed,29);
 await p.locator('.film-topbar button').filter({hasText:mobile?'Hide settings':'설정 닫기'}).click();
 assert.deepEqual(await p.locator('.film-crop').boundingBox(),crop);
 const start=await bearing(p);await p.locator('.film-play').click();assert.equal(await p.locator('.film-count').count(),0);
 await p.waitForSelector('.filming-ui[data-status=playing]');await p.waitForTimeout(1300);
 assert.ok(Math.abs(await bearing(p)-start)>20,'continuous rotation crosses 360');
 // Move mouse to reveal controls; user interaction with the map pauses rotation.
 await p.mouse.move(crop.x+crop.width/2,crop.y+crop.height/2);
 await p.mouse.down();await p.mouse.move(crop.x+crop.width/2+15,crop.y+crop.height/2+8,{steps:3});await p.mouse.up();
 await p.waitForSelector('.filming-ui[data-status=paused]');
 await p.waitForTimeout(300);const stopped=await bearing(p);await p.waitForTimeout(400);assert.ok(Math.abs(await bearing(p)-stopped)<.01);
 const storedBefore=(await raw()).saved[0].query;
 await p.locator('.film-message button').click();
 assert.notEqual((await raw()).saved[0].query,storedBefore);
 assert.equal((await raw()).saved[0].name,'View A');assert.equal((await raw()).folders[0].film.shots.a.speed,29);
 await p.screenshot({path:'.tmp/shots/filming/'+(mobile?'mobile-en':'desktop-ko')+'.png'});
 // Next scene transitions and finishes without closing the filming UI.
 await p.locator('.film-play').click();
 await p.locator('.film-transport button').filter({hasText:mobile?'Next scene':'다음 장면'}).click();
 await p.waitForSelector('.filming-ui[data-status=ended]',{timeout:60000});
 assert.equal(await p.locator('.filming-ui').count(),1);
 await p.locator('.film-play').click();await p.waitForSelector('.filming-ui[data-status=playing]',{timeout:60000});
 await p.locator('.film-topbar button').filter({hasText:mobile?'Exit':'종료'}).click();
 await p.waitForSelector('.filming-ui',{state:'detached',timeout:60000});
 const restored=await cam(p);original.forEach((v,i)=>assert.ok(Math.abs(v-restored[i])<.001,'restore camera '+i));
 assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('winegis.basemap'),localStorage.getItem('winegis.language')]),originalPrefs);
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS filming crop, immediate preview, rotation, pause, overwrite, next/end, exit restoration',mobile?'mobile en':'desktop ko');
}
}finally{await b.close();}

// Local-only failure and restoration checks.
import {launch} from './browser.mjs';import assert from 'node:assert/strict';
const b=await launch();try{
 const p=await b.newPage({viewport:{width:1280,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto((process.argv[2]??'http://127.0.0.1:8090')+'/?debug&lang=ko');await p.waitForFunction(()=>window.__map?.loaded(),null,{timeout:60000});
 await p.evaluate(()=>{
 const raw={v:1,region:'burgundy',basemap:'atlas',analysis:'aspect',layers:{grades:false,lieuxdits:false,soil:false,soilOpacity:.6,hydro:true,domaines:false}};
 const q=new URLSearchParams({lang:'en',view:'4.955,47.18,13.4,25,45',terrain:'1',scene:JSON.stringify(raw)});
 localStorage.setItem('winegis.scenes.v1',JSON.stringify({v:2,folders:[{id:'f',name:'Film',film:{ratio:'16:9',shots:{}}}],saved:[{id:'s',name:'Scene',query:'?'+q,folderId:'f'}],lastFolder:'f'}));
 });await p.reload();await p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded(),null,{timeout:60000});
 const orig=await p.evaluate(()=>[window.__map.getStyle().sources,window.__map.getTerrain(),window.__map.getPitch(),document.documentElement.lang]);
 await p.locator('.search-bar > button').first().click();await p.locator('.library-tabs button').nth(1).click();await p.locator('.folder-open').filter({hasText:'Film'}).click();await p.locator('.folder-film').click();
 await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
 assert.equal(await p.locator('html').getAttribute('lang'),'en');
 assert.equal(await p.evaluate(()=>window.__map.getPitch()),45);assert.ok(await p.evaluate(()=>window.__map.getTerrain()));
 const saveBefore=await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1'));
 await p.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='winegis.scenes.v1')throw Error('quota');return window.__set.call(this,k,v)}});
 await p.getByRole('button',{name:'1:1',exact:true}).click();
 assert.equal(await p.locator('.film-message').count(),0,'draft edits do not write library storage');
 assert.equal(await p.evaluate(()=>localStorage.getItem('winegis.scenes.v1')),saveBefore);
 await p.evaluate(()=>{Storage.prototype.setItem=window.__set;window.__map.fire('error',{error:new Error('test tile error')})});
 await p.waitForSelector('.filming-ui[data-status=error]');await p.locator('.film-play').click();await p.waitForSelector('.filming-ui[data-status=ready]',{timeout:60000});
 await p.keyboard.press('Escape');await p.getByRole('button',{name:'Exit',exact:true}).click();await p.waitForSelector('.filming-ui',{state:'detached',timeout:60000});
 assert.equal(await p.locator('html').getAttribute('lang'),'ko');assert.equal(await p.evaluate(()=>window.__map.getPitch()),orig[2]);assert.deepEqual(await p.evaluate(()=>window.__map.getTerrain()),orig[1]);
 assert.deepEqual(Object.keys(await p.evaluate(()=>window.__map.getStyle().sources)).sort(),Object.keys(orig[0]).sort());assert.deepEqual(errors,[]);
 console.log('PASS plan/3D/language restoration, draft isolation from storage quota, tile error/retry, Escape');
}finally{await b.close()}

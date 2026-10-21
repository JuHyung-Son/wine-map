// Compare baseline/optimized imagery traffic with identical cameras and no HTTP cache.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8101';
const optimized=process.argv.includes('--optimized');
const browser=await launch();
try{
 const page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
 const idle=()=>page.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:120000});
 await page.goto(base+'/?debug');
 await page.waitForFunction(()=>!!window.__map,null,{timeout:120000});
 await idle();
 let requests=[];
 page.on('request',r=>{if(/\/ign\/(maps|wmts)\//.test(r.url()))requests.push(r.url())});
 for(const [name,lon,lat] of [['bordeaux',-.58,44.85],['ribera',-3.8,41.65],['napa',-122.3,38.5]]){
  // Clear the previous source cache by reloading before each region.
  await page.reload();await page.waitForFunction(()=>!!window.__map,null,{timeout:120000});await idle();
  if(name==='napa'){await page.getByRole('radio',{name:'나파 밸리',exact:true}).click();await idle();}
  requests=[];
  await page.evaluate(([lon,lat])=>window.__map.jumpTo({center:[lon,lat],zoom:14,pitch:0}),[lon,lat]);await idle();
  await page.evaluate(()=>window.__map.panBy([640,0],{duration:500}));await idle();
  const world=requests.filter(u=>u.includes('/maps/world/'));
  const detail=requests.filter(u=>!u.includes('/maps/world/'));
  assert.ok(world.length>0,name+' missing overview');
  assert.ok(detail.length>0,name+' missing detail');
  if(optimized)assert.ok(world.every(u=>Number(new URL(u).pathname.split('/')[4])<=11),name+' high-resolution overview');
  console.log(JSON.stringify({name,requests:requests.length,overview:world.length,detail:detail.length,uniqueOverview:new Set(world).size}));
  await page.screenshot({path:`../.tmp/shots/overview-${optimized?'after':'before'}-${name}.png`});
 }
}finally{await browser.close()}

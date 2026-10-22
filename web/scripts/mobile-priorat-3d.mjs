import assert from 'node:assert/strict';
import {webkit} from 'playwright';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8101';
const browser=process.argv.includes('--webkit')?await webkit.launch():await launch();
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 await context.addInitScript(()=>localStorage.setItem('winegis.guide.v1','done'));
 const page=await context.newPage();
 const failures=[],errors=[];
 page.on('crash',()=>failures.push('page crash'));
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/?debug&lang=ko');
 const idle=()=>page.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:120000});
 await idle();
 await page.locator('.region-explore').click();
 await page.getByRole('radio',{name:'프리오랏',exact:true}).click();
 await page.locator('dialog[open]').getByRole('button',{name:'닫기',exact:true}).click();
 await idle();
 await page.evaluate(()=>{window.__lost=0;window.__map.getCanvas().addEventListener('webglcontextlost',()=>window.__lost++);});
 for(const zoom of [12,14,16,18,18]){
  await page.evaluate(zoom=>window.__map.jumpTo({zoom}),zoom);
  await page.locator('.terrain-ctrl button').click();await idle();
  assert.equal(await page.evaluate(()=>!!window.__map.getTerrain()),true);
  await page.evaluate(()=>window.__map.panBy([120,80],{duration:300}));await idle();
  const state=await page.evaluate(()=>{
   const m=window.__map,c=m.getCanvas(),gl=c.getContext('webgl2');
   return {zoom:m.getZoom(),pitch:m.getPitch(),canvas:[c.width,c.height],pixelRatio:m.getPixelRatio(),antialias:gl?.getContextAttributes()?.antialias,lost:window.__lost};
  });
  console.log(JSON.stringify(state));
  const stacks=await page.evaluate(()=>window.__map.painter.renderToTexture._stacks.length);
  assert.equal(stacks,1,'terrain drapes must use one texture stack');
  assert.ok(Number.isFinite(state.zoom) && state.zoom <= 18);
  assert.ok(state.pitch >= 50);
  if(process.argv.includes('--budget')){assert.equal(state.pixelRatio,2);assert.equal(state.antialias,false);assert.ok(state.canvas[0]<=780&&state.canvas[1]<=1688);}
  await page.screenshot({path:`../.tmp/shots/mobile-priorat-3d-${zoom}.png`});
  await page.locator('.terrain-ctrl button').click();await idle();
  assert.equal(await page.evaluate(()=>window.__map.getTerrain()),null);
 }
 assert.equal(await page.evaluate(()=>window.__lost),0);
 assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
}finally{await browser.close()}

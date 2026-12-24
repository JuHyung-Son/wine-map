// CHROME=... node web/scripts/export.mjs [local base URL]
import { selectRegion } from './region-navigation.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { launch } from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090', out='.tmp/shots/export';
mkdirSync(out,{recursive:true});
const browser=await launch();
const idle=p=>p.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
const state=p=>p.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom(),bearing:window.__map.getBearing(),pitch:window.__map.getPitch(),storage:JSON.stringify(localStorage)}));
async function open(p){
 if(p.viewportSize().width<=720) await p.locator('.creation-toggle').click();
 const e=await p.locator('.export-ctrl').boundingBox();assert.ok(e,'export is visible');
 if(p.viewportSize().width<=720 && await p.locator('.app.with-panel').count()) {
  const panel=await p.locator('.place').boundingBox();assert.ok(panel&&e.y+e.height<=panel.y,'export above mobile panel');
 } else {
  const profile=await p.locator('.profile-ctrl').boundingBox();assert.ok(profile&&e.y+e.height<=profile.y,'export above profile');
 }
 await p.locator('.export-ctrl button').click();await p.locator('.crop-stage').waitFor({timeout:30000});await p.waitForFunction(()=>!!document.querySelector('.export-preview canvas'));
}
try {
 for(const mobile of [false,true]) for(const lang of ['ko','en','ja']) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:mobile?2:1,hasTouch:mobile});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/?debug&lang=${lang}`);await idle(page);
  // A real selection and tilted close-up, not just an empty overview.
  await page.locator('input[type=search]').fill('romanee conti');
  await page.locator('#search-results button').first().click();await idle(page);
  await page.evaluate(()=>window.__map.jumpTo({zoom:14,pitch:35,bearing:15}));await idle(page);
  const before=await state(page);await open(page);
  for (const handle of await page.locator('.crop-handle').all()) {
   const style=await handle.evaluate(el=>{const s=getComputedStyle(el),p=getComputedStyle(el,'::after');return {background:s.backgroundColor,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,line:p.borderTopWidth,color:p.borderTopColor};});
   assert.equal(style.background,'rgba(0, 0, 0, 0)','handle has no filled square');
   assert.ok(style.width>=28 && style.height>=28,'resize hit area is preserved');
   assert.equal(style.line,'3px');assert.equal(style.color,'rgb(255, 255, 255)');
  }
  assert.equal(await page.locator('.map-export input[type=text]').count(),0,'no title input');
  assert.equal(await page.locator('.export-ratios [data-ratio="free"]').getAttribute('aria-pressed'),'true','free ratio is the default');
  assert.equal(await page.locator('.export-credits input').isChecked(),true,'atlas caption default on');
  assert.ok(await page.locator('.export-preview canvas').evaluate(c=>c.width >= innerWidth*2));
  await page.locator('.export-credits input').uncheck();
  const withoutCredits=await page.locator('.export-preview canvas').evaluate(c=>c.toDataURL());
  await page.locator('.export-credits input').check();
  assert.notEqual(await page.locator('.export-preview canvas').evaluate(c=>c.toDataURL()),withoutCredits);
  await page.locator('.export-credits input').uncheck();
  assert.equal(await page.locator('.export-preview canvas').evaluate(c=>c.toDataURL()),withoutCredits);
  const choose=value=>page.locator(`.export-ratios button[data-ratio="${value}"]`).click();
  assert.equal(await page.locator('.export-ratios button').count(),5);
  assert.equal(await page.locator('.map-export select').count(),0);
  for(const [value,ratio] of [['1',1],[String(16/9),16/9],[String(9/16),9/16]]) {
   await choose(value);
   await page.waitForFunction(r=>{const c=document.querySelector('.export-preview canvas');return c&&Math.abs(c.width/c.height-r)<.01},ratio);
   const dimensions=await page.locator('.export-preview canvas').evaluate(c=>[c.width,c.height]);
   const downloadPromise=page.waitForEvent('download');await page.locator('.map-export footer button').first().click();
   const download=await downloadPromise;await download.saveAs(`${out}/${mobile?'mobile':'desktop'}-${lang}-${value.replace('.','_')}.png`);
   const bytes=readFileSync(await download.path());assert.equal(bytes.toString('ascii',1,4),'PNG');
   assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions);
   assert.equal('data:image/png;base64,'+bytes.toString('base64'),await page.locator('.export-preview canvas').evaluate(c=>c.toDataURL()),'download matches credits-off preview exactly');
  }
  await choose('1');
  const handle=page.locator('.crop-handle.se');await handle.focus();await page.keyboard.press('Shift+ArrowLeft');
  const corner=await handle.boundingBox();
  const previousSize=await page.locator('.export-preview canvas').evaluate(c=>c.width);
  if(mobile) {
   const cdp=await page.context().newCDPSession(page), x=corner.x+corner.width/2, y=corner.y+corner.height/2;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-10,y:y-10}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  } else {
   await page.mouse.move(corner.x+14,corner.y+14);await page.mouse.down();await page.mouse.move(corner.x+4,corner.y+4);await page.mouse.up();
  }
  await page.waitForFunction(w=>document.querySelector('.export-preview canvas')?.width<w,previousSize);
  const crop=await page.locator('.crop-selection').boundingBox();
  await page.mouse.move(crop.x+crop.width/2,crop.y+crop.height/2);await page.mouse.down();await page.mouse.move(crop.x+crop.width/2+10,crop.y+crop.height/2+10);await page.mouse.up();
  await choose('free');await handle.focus();await page.keyboard.press('Shift+ArrowUp');
  const pixels=await page.locator('.export-preview canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,Math.floor(c.height/2)).data;const colors=new Set();for(let i=0;i<d.length;i+=400)colors.add(`${d[i]},${d[i+1]},${d[i+2]}`);return colors.size});
  assert.ok(pixels>20,`nonblank map, colors=${pixels}`);
  await page.screenshot({path:`${out}/${mobile?'mobile':'desktop'}-${lang}-editor.png`});
  await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);assert.deepEqual(await state(page),before);
  // Another region, then refresh: export must not mutate persistence/navigation.
  await page.locator('.search-bar > button').last().click();
  await selectRegion(page, lang==='ko'?'보르도':lang==='ja'?'ボルドー':'Bordeaux', mobile);await idle(page);
  await page.reload();await idle(page);await open(page);await page.locator('.map-export header button').click();
  assert.deepEqual(errors,[]);await page.close();console.log(`PASS ${mobile?'mobile':'desktop'} ${lang}`);
 }
 // A recorded MapLibre load error must never produce a successful download.
 const page=await browser.newPage();await page.goto(`${base}/?debug`);await idle(page);
 await page.evaluate(()=>window.__map.fire('error',{error:new Error('export regression: failed source')}));
 await page.locator('.export-ctrl button').click();
 await page.locator('.map-export [role=alert]').waitFor();assert.equal(await page.locator('.export-preview canvas').count(),0);await page.close();
 console.log('PASS load-error guard');
 // Opened during a flight, the picture still carries the legend of the place it shows.
 const flight=await browser.newPage({viewport:{width:1440,height:900}});await flight.goto(`${base}/?debug&lang=en`);await idle(flight);
 const jump=center=>flight.evaluate(center=>window.__map.jumpTo({center,zoom:11}),center);
 const legend=async()=>{ // the first row of the caption, once the picture is there
  await flight.locator('.crop-stage').waitFor({timeout:60000});await flight.waitForFunction(()=>!!document.querySelector('.export-preview canvas'));
  const row=await flight.locator('.export-preview canvas').evaluate(c=>{const s=Math.max(12,Math.min(22,Math.round(c.width/100))),o=document.createElement('canvas');o.width=c.width;o.height=Math.round(s*3.6);o.getContext('2d').drawImage(c,0,0);return o.toDataURL();});
  await flight.keyboard.press('Escape');return row;
 };
 await jump([4.955,47.165]);await idle(flight);await flight.waitForTimeout(500);
 await flight.locator('.export-ctrl button').click();const origin=await legend();
 await flight.evaluate(()=>{window.__map.easeTo({center:[-122.4,38.44],zoom:11,duration:2000});document.querySelector('.export-ctrl button').click();});
 const opened=await legend();await idle(flight);await flight.waitForTimeout(500);
 await flight.locator('.export-ctrl button').click();const rested=await legend();
 assert.ok(rested!==origin,'the two places have different legends');assert.ok(opened===rested,'legend of the captured view');
 await flight.close();console.log('PASS legend after a flight');
} finally {await browser.close();}

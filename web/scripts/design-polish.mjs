// Regression checks for map navigation, overlays and mobile detail density.
// CHROME=... node web/scripts/design-polish.mjs http://127.0.0.1:8090 [outDir]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const out=process.argv[3]??'.tmp/shots/design-polish';
mkdirSync(out,{recursive:true});
const browser=await launch();
const results=[];
async function checkLandscapeTools(page,width,height,withPanel) {
 await page.setViewportSize({width,height});
 await page.locator('.creation-toggle').click({timeout:5000});
 for(const tool of withPanel?['scene','export','film']:['annotation','scene','export','film']) {
  const button=page.locator('.'+tool+'-ctrl button');
  await button.click({trial:true,timeout:5000});
  assert(await button.evaluate(el=>{
   const {x,y,width,height}=el.getBoundingClientRect();
   return width>=32 && height>=32 && el.contains(document.elementFromPoint(x+width/2,y+height/2));
  }),tool+' is reachable in landscape');
 }
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});
}
try {
 for(const width of [1440,390]) for(const lang of ['ko','en','ja']) {
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/?debug&lang=${lang}`);
  const idle=()=>page.waitForFunction(()=>window.__map?.getSource('climats')&&window.__map.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
  await idle();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(width===1440) {
   const nav=await page.locator('.region-chips').boundingBox(), language=await page.locator('.language-switcher').boundingBox();
   assert(nav&&language&&nav.x+nav.width+8<=language.x,'region strip must not cover language controls');
   await page.locator('.region-chips').evaluate(el=>{el.scrollLeft=el.scrollWidth;});
   assert(await page.locator('.region-chips').evaluate(el=>el.scrollLeft>0),'remaining regions are reachable');
  } else {
   await page.locator('.mobile-legend summary').first().click();
   assert(await page.locator('.mobile-legend .legend').first().isVisible(),'mobile legend opens');
   await page.locator('.mobile-legend summary').first().click();
   const top=await page.locator('.top-left').boundingBox();
   assert(top && top.y + top.height <= 96, 'compact search and region picker');
   assert.equal(await page.locator('.top-left .story-entry,.app > .help,.app > .reels-shortcut').count(),0);
   await page.locator('.search-bar > button').first().click();
   const drawer=page.locator('.drawer.open');
   for(const selector of ['.help-btn','.reels-shortcut a','.story-chip']) await drawer.locator(selector).first().waitFor();
   await drawer.locator('.drawer-head button').click();
   await page.waitForFunction(()=>document.querySelector('.drawer').getBoundingClientRect().right<=0);
   const toggle=page.locator('.creation-toggle');
   const tools=page.locator('#creation-actions');
   assert.equal(await tools.isVisible(),false);
   for(const selector of ['.creation-toggle','.profile-ctrl button','.terrain-ctrl button','.maplibregl-ctrl-zoom-in','.maplibregl-ctrl-zoom-out','.maplibregl-ctrl-compass']) {
    const box=await page.locator(selector).boundingBox();
    assert(box && box.width===36 && box.height===36,selector);
   }
   await toggle.click();
   for(const selector of ['.annotation-ctrl','.scene-ctrl','.export-ctrl','.film-ctrl']) {
    const box=await tools.locator(selector+' button').boundingBox();
    assert(box && box.width>=32 && box.height>=32 && box.x>=0 && box.y>=top.y+top.height,selector);
   }
   await page.keyboard.press('Escape');
   assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   await toggle.click();
   await page.locator('.maplibregl-canvas').click({position:{x:100,y:230}});
   assert.equal(await tools.isVisible(),false);
   if(lang==='ko') { await checkLandscapeTools(page,568,320,false); await idle(); }
  }
  await page.screenshot({path:`${out}/${width}-${lang}-home.png`});
  if(width===1440) await page.locator('.reels-shortcut-close').click();
  await page.locator('input[type=search]').fill('romanee conti');
  await page.locator('#search-results button').first().waitFor();await page.keyboard.press('Enter');
  await page.locator('.place h2').waitFor();await idle();
  if(width===390) {
   if(lang==='ko') { await checkLandscapeTools(page,667,375,true); await idle(); }
   const panel=await page.locator('.place').boundingBox(), fact=await page.locator('.place .facts').first().boundingBox();
   assert(panel&&fact&&fact.y+30<panel.y+panel.height,'actual vineyard facts visible without scrolling');
   assert.equal(await page.locator('.place-tools').getAttribute('open'),null);
   await page.locator('.place-tools > summary').click();
   const save=page.locator('.place-tools .item-actions button[aria-pressed]');
   await save.click();assert.equal(await save.getAttribute('aria-pressed'),'true');
   await page.locator('.place-tools > summary').click();
   await page.locator('.mobile-legend > summary').click();
   assert(await page.locator('.mobile-legend .legend').first().isVisible(),'legend remains available with detail open');
   await page.locator('.mobile-legend > summary').click();
  }
  await page.screenshot({path:`${out}/${width}-${lang}-detail.png`});
  await page.locator('.place-close').click();await page.locator('.layer-tile').click();
  assert(await page.locator('.layer-card').isVisible());
  assert.equal(await page.locator('.kept-highlights').isVisible(),false,'highlights do not cover layer settings');
  await page.screenshot({path:`${out}/${width}-${lang}-layers.png`});
  await page.keyboard.press('Escape');assert.equal(await page.locator('.kept-highlights').isVisible(),width===1440);
  if(lang==='ko') {
   await page.locator('.layer-tile').click();await page.locator('.layer-card .layer-group button').filter({hasText:/^지도$/}).click();await page.keyboard.press('Escape');await idle();
   if(width===390)await page.locator('.region-explore').click();
   await page.getByRole('radio',{name:'보르도',exact:true}).click();await idle();
   assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),'plan');
   assert.equal(await page.locator('html').getAttribute('lang'),'ko');
   await page.reload();await idle();assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),'plan');
   await page.screenshot({path:`${out}/${width}-bordeaux-reload.png`});
  }
  assert.deepEqual(errors,[]);results.push({width,lang,passed:true});await page.close();
 }
 console.log(JSON.stringify(results,null,2));
} finally {await browser.close();}

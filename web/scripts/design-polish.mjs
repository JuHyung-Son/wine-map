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
try {
 for(const width of [1440,390]) for(const lang of ['ko','en','ja']) {
  const page=await browser.newPage({viewport:{width,height:width===390?844:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/?debug&lang=${lang}`);
  const idle=()=>page.waitForFunction(()=>window.__map?.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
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
   const sizes=await page.locator('.maplibregl-ctrl-group button').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width).map(n=>({w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));
   assert(sizes.length>=6); assert(sizes.every(s=>s.w>=44&&s.h>=44),'44px map targets');
   const scene=await page.locator('.scene-ctrl').boundingBox(), exp=await page.locator('.export-ctrl').boundingBox(), film=await page.locator('.film-ctrl').boundingBox();
   assert(scene&&exp&&film);assert(Math.abs(scene.y+scene.height-exp.y)<2&&Math.abs(exp.y+exp.height-film.y)<2,'creation tools form one group');
   assert(await page.locator('.creation-tools-label').isVisible());
  }
  await page.screenshot({path:`${out}/${width}-${lang}-home.png`});
  await page.locator('input[type=search]').fill('romanee conti');
  await page.locator('#search-results button').first().waitFor();await page.keyboard.press('Enter');
  await page.locator('.place h2').waitFor();await idle();
  if(width===390) {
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
  await page.keyboard.press('Escape');assert(await page.locator('.kept-highlights').isVisible());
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

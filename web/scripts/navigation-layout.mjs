// Regression: floating map controls must not become a permanent navigation rail.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
await mkdir('.tmp/shots/navigation-layout',{recursive:true});
const browser=await launch();
try {
 for(const width of [1440,390]) for(const lang of ['ko','en']) {
  const p=await browser.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(value=>localStorage.setItem('winegis.basemap',value),lang==='en'?'plan':'satellite');
  await p.goto(`${base}/?debug&lang=${lang}`);
  await p.waitForFunction(()=>window.__map?.isStyleLoaded());
  await p.locator('.region-seg').waitFor({state:width===390?'hidden':'visible'});
  assert.equal(await p.locator('.map-catalog,.explore-brand').count(),0);
  const box=await p.locator('.top-left').boundingBox();
  assert.ok(box&&box.x>0&&box.y>0&&box.height<250,'floating controls leave the map open');
  assert.equal(await p.locator('.top-left').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await p.locator('.search').evaluate(e=>getComputedStyle(e).borderRadius),'24px');
  if(width===1440) assert.ok(await p.locator('.appellation-select').isVisible(),'AOC dropdown restored');
  const storage=await p.evaluate(()=>JSON.stringify(localStorage));
  await p.locator('input[type=search]').fill('romanee conti');
  await p.locator('#search-results button').first().click();
  await p.locator('.place').waitFor();
  const panel=await p.locator('.place').boundingBox();assert.ok(panel&&panel.x===0,'detail panel starts at left edge');
  if(width===1440) {
   assert.equal(await p.locator('.region-chips').count(),0,'desktop region controls yield to open detail');
   const toggle=p.locator('.place-toggle');
   await toggle.click();
   assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   await p.locator('.region-seg').waitFor({state:'visible'});
   await toggle.click();
   assert.equal(await toggle.getAttribute('aria-expanded'),'true');
   assert.equal(await p.locator('.region-chips').count(),0);
   await toggle.click();
  } else {
   await p.locator('.place-close').click();
   await p.locator('.region-explore').click();
  }
  await p.getByRole('radio',{name:lang==='ko'?'론':'Rhône',exact:true}).click();
  assert.equal(await p.locator('.place-toggle').count(),0,'switching region clears the collapsed selection');
  if(width===390) await p.locator('.region-sheet header button').click();
  await p.evaluate(()=>window.__map.jumpTo({center:[4.9,44.2],zoom:7}));
  // At overview scale the region fills are visible, not the parcel outlines.
  await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['rh-fill']}).length>0);
  await p.waitForFunction(()=>window.__map.areTilesLoaded(),null,{timeout:90000});
  await p.screenshot({path:`.tmp/shots/navigation-layout/${width}-${lang}.png`});
  await p.reload();await p.waitForFunction(()=>window.__map?.isStyleLoaded());
  assert.equal(await p.locator('.map-catalog,.explore-brand').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Navigation must not replace the user's stored background choice.
  const old=JSON.parse(storage),now=await p.evaluate(()=>({...localStorage}));
  for(const key of Object.keys(old).filter(k=>/basemap/i.test(k)))assert.equal(now[key],old[key]);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS floating navigation/detail/Rhône z7/reload',width,lang);
 }
} finally {await browser.close();}

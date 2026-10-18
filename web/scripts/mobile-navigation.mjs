import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8092';
const browser=await launch();
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/?debug&lang=ko');await page.waitForFunction(()=>window.__map?.isStyleLoaded());
  // Never select Rhône/Bordeaux: pan there while Burgundy remains the navigation choice.
  for(const [prefix,center,zoom] of [['rhone',[4.82,44.7],7],['bordeaux',[-.5,44.95],7.5]]){
   await page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom}),{center,zoom});
   await page.waitForFunction(prefix=>window.__map.queryRenderedFeatures({layers:['region-label']}).some(f=>f.properties.id.startsWith(prefix)),prefix);
   await page.screenshot({path:`.tmp/shots/global-${prefix}-${width}.png`});
  }
  if(width===390){
   assert.equal(await page.locator('.appellation-select:visible').count(),0);
   assert.equal(await page.locator('.language-switcher:visible').count(),0);
   assert.ok((await page.locator('.region-explore').boundingBox()).y<120);
   await page.getByRole('button',{name:/지역 탐색/}).click();
   const sheet=page.locator('dialog[open]');await sheet.waitFor();
   for(const name of ['보르도','론','상파뉴','부르고뉴']){
    await sheet.getByRole('radio',{name,exact:true}).click();
    assert.ok(await sheet.isVisible());
   }
   await sheet.getByRole('radio',{name:'상파뉴',exact:true}).click();
   await page.screenshot({path:'.tmp/shots/mobile-explore-open.png'});
   await sheet.getByRole('button',{name:'English',exact:true}).click();
   assert.ok(await sheet.isVisible());
   await page.getByLabel('Champagne district').count();
   await page.locator('.champagne-controls select').first().selectOption('blancs');
   await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
   await page.locator('.place-close').click();
   await page.getByRole('button',{name:/Explore regions/}).click();
   await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
   await page.screenshot({path:'.tmp/shots/mobile-explore-closed.png'});
  }else{
   assert.equal(await page.locator('.region-explore').count(),0);
   assert.ok(await page.locator('.appellation-select').isVisible());
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS: mobile sheet/navigation/locale/escape; desktop unchanged; Bordeaux/Rhône overview labels without selection at both widths');
}finally{await browser.close();}

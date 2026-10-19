import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
try {
 await page.goto(base+'/?debug&lang=ko');
 await page.waitForFunction(()=>window.__map?.getLayer('ava-label'));
 for(const [center,zoom,legend,layer] of [
  [[4.85,47.12],11,'등급 범례','aoc-outline'],
  [[4.02,49.09],11,'경계 종류 범례','cp-commune-outline'],
  [[-122.4,38.44],11,'AVA 범례','ava-outline'],
  [[-123.2,45.2],11,'AVA 범례','ava-outline'],
 ]) {
  await page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom}),{center,zoom});
  await page.waitForFunction(layer=>window.__map.queryRenderedFeatures({layers:[layer]}).length>0,layer);
  await page.getByRole('list',{name:legend,exact:true}).waitFor();
  if(legend==='AVA 범례') assert.equal(await page.getByRole('list',{name:'등급 범례',exact:true}).count(),0);
  assert.equal(await page.getByRole('radio',{name:'부르고뉴',exact:true}).getAttribute('aria-checked'),'true');
 }
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 await page.getByRole('checkbox').first().uncheck();
 await page.waitForFunction(()=>document.querySelectorAll('.legends .legend').length===0);
 await page.getByRole('checkbox').first().check();
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 await page.getByRole('list',{name:'AVA 범례',exact:true}).waitFor();
 await page.getByRole('button',{name:'English',exact:true}).click();
 assert.doesNotMatch(await page.locator('.legends').innerText(),/[가-힣]/);
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:'.tmp/shots/visible-legends-mobile.png'});
 console.log('PASS: legends follow rendered Burgundy/Champagne/US layers without navigation changes, toggle off/on, EN/mobile');
} finally {await browser.close();}

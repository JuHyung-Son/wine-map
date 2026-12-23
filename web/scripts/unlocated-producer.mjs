import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
const snapshot=()=>page.evaluate(()=>{const m=window.__map;return {center:m.getCenter().toArray(),zoom:m.getZoom(),sources:Object.keys(m.getStyle().sources).sort(),basemap:localStorage.getItem('winegis.basemap')};});
try {
 for(const background of ['satellite','atlas']) {
  await page.addInitScript(value=>localStorage.setItem('winegis.basemap',value),background);
  await page.goto(base+'/?debug&lang=ko');
  await page.waitForFunction(()=>window.__map?.getLayer("aoc-outline")&&window.__map.isStyleLoaded()&&!window.__map.isMoving());
  const before=await snapshot();
  await page.getByRole('combobox',{name:'밭·생산자·뀌베 검색 또는 라벨 해석'}).fill('코리슨');
  await page.getByRole('option').filter({hasText:/^Corison Winery/}).click();
  await page.getByRole('heading',{name:'Corison Winery',exact:true}).waitFor();
  assert.deepEqual(await snapshot(),before,'unlocated producer search must preserve map');
  await page.getByRole('button',{name:'Kronos Vineyard Cabernet Sauvignon'}).click();
  await page.getByRole('heading',{name:'Kronos Vineyard Cabernet Sauvignon',exact:true}).waitFor();
  await page.getByLabel('뀌베 정보').getByRole('button',{name:'Corison Winery',exact:true}).click();
  await page.getByRole('heading',{name:'Corison Winery',exact:true}).waitFor();
  assert.deepEqual(await snapshot(),before,'wine-to-producer link must preserve map');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'.tmp/shots/unlocated-producer-'+background+'.png'});
  await page.reload();await page.waitForFunction(()=>window.__map?.isStyleLoaded());
  assert.equal((await snapshot()).basemap,background);
  await page.setViewportSize({width:1440,height:1000});
 }
 console.log('PASS: unlocated producer search and wine return preserve camera, raster sources and both saved backgrounds; mobile/reload');
} finally {await browser.close();}

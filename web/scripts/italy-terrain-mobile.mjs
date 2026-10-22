// Phone credit disclosure must not cover the map, including desktop -> phone resize.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const browser=await launch();
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto(`${base}/?debug&lang=en`);
 await page.waitForFunction(()=>!!window.__map);
 await page.getByRole('radio',{name:'Etna',exact:true}).click();
 await page.waitForFunction(()=>!window.__map.isMoving());
 await page.getByRole('button',{name:'Region information',exact:true}).click();
 await page.getByText('Terrain data',{exact:true}).click();
 assert.match(await page.locator('.place').innerText(),/TINITALY 1.1.*10 m/);
 assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
 await page.locator('.place-close').click();
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>!document.querySelector('.maplibregl-ctrl-attrib')?.classList.contains('maplibregl-compact-show'));
 assert.ok((await page.locator('.maplibregl-ctrl-attrib').boundingBox()).height<60);
 await page.locator('.maplibregl-ctrl-attrib-button').click();
 await page.waitForFunction(()=>document.querySelector('.maplibregl-ctrl-attrib')?.classList.contains('maplibregl-compact-show'));
 assert.match(await page.locator('.maplibregl-ctrl-attrib').innerText(),/OpenStreetMap/);
 await page.locator('.maplibregl-ctrl-attrib-button').click();
 await page.locator('.terrain-ctrl button').click();
 await page.waitForFunction(()=>window.__map.getTerrain()&&!window.__map.isMoving());
 assert.ok((await page.locator('.maplibregl-ctrl-attrib').boundingBox()).height<60);
 await page.locator('.maplibregl-ctrl-attrib-button').click();
 await page.waitForFunction(()=>document.querySelector('.maplibregl-ctrl-attrib')?.textContent.includes('TINITALY'));
 assert.match(await page.locator('.maplibregl-ctrl-attrib').innerText(),/TINITALY/);
 await page.locator('.maplibregl-ctrl-attrib-button').click();
 mkdirSync('.tmp/shots/italy-terrain',{recursive:true});
 await page.screenshot({path:'.tmp/shots/italy-terrain/mobile-credits.png'});
 console.log('PASS: English terrain disclosure, mobile resize folds sources, full credits still reopen, 3D toggle preserves compact layout');
} finally {await browser.close();}

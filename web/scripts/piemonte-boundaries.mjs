// Local regression: both regions in one viewport, legal/admin separation and persistence.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const out='.tmp/shots/piemonte-boundaries';mkdirSync(out,{recursive:true});
const browser=await launch();const errors=[];
try {
 for(const [lang,width,height] of [['ko',1440,1000],['en',390,844]]) {
  const page=await browser.newPage({viewport:{width,height}});
  page.on('pageerror',e=>errors.push(e.message));
  // Keep the viewport wide enough to contain both regions even on a phone.
  const jump=async()=>{
   await page.waitForFunction(()=>!!window.__map);
   await page.evaluate(()=>window.__map.jumpTo({center:[8.025,44.67],zoom:11,pitch:0}));
   await page.waitForFunction(()=>['barolo-boundary-fill','barbaresco-boundary-fill','barolo-municipal-boundary-outline','barbaresco-municipal-boundary-outline'].every(id=>window.__map.queryRenderedFeatures({layers:[id]}).length>0));
  };
  await page.goto(`${base}/?lang=${lang}&debug`);await jump();
  if(width<720)assert.ok((await page.locator('.maplibregl-ctrl-attrib').boundingBox()).height<60,'phone credits cover the map');
  const admin=page.locator('.legend').filter({hasText:lang==='ko'?'코뮌 행정 경계':'Commune boundaries'});
  await admin.waitFor({state:'attached'});assert.equal(await admin.count(),1);assert.equal(await admin.isVisible(),width>720);
  const legal=page.locator('.legend').filter({hasText:'Barolo DOCG'});
  await legal.waitFor({state:'attached'});assert.equal(await legal.count(),1);assert.match(await legal.textContent(),/Barbaresco DOCG/);
  if(lang==='en')assert.doesNotMatch(await page.locator('.legends').textContent(),/[가-힣]/);
  await page.screenshot({path:`${out}/both-${lang}.png`});
  // Below municipal production-context zoom, click the production zone without choosing its navigation button.
  await page.evaluate(()=>window.__map.jumpTo({center:[7.96,44.62],zoom:8.8}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['barolo-boundary-fill']}).length>0);
  const point=await page.evaluate(()=>{
   const m=window.__map;
   for(let y=130;y<m.getCanvas().clientHeight-200;y+=40)for(let x=70;x<m.getCanvas().clientWidth-50;x+=40){
    const fs=m.queryRenderedFeatures([x,y],{layers:['barolo-boundary-fill','barolo-municipal-boundary-hit','domaine-dot','region-origin-label']});
    if(fs.some(f=>f.layer.id==='barolo-boundary-fill')&&!fs.some(f=>/municipal-boundary|domaine|vineyard|origin-label/.test(f.layer.id)))return{x,y};
   }
   throw Error('No unoccluded Barolo production-zone hit target');
  });
  console.log('click legal zone',lang,point);
  await page.mouse.click(point.x,point.y);
  await page.waitForFunction(()=>document.querySelector('.place')?.textContent?.includes('MGA')).catch(async e=>{console.log(await page.locator('body').innerText());await page.screenshot({path:`${out}/failure-${lang}.png`});throw e;});
  assert.match(await page.locator('.place').innerText(),/DOCG/);
  await page.locator('.place-close').click();
  await page.evaluate(()=>window.__map.jumpTo({center:[11.37,43.49],zoom:11}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['italy-units-geography-fill']}).length>0);
  await page.waitForFunction(()=>![...document.querySelectorAll('.legend')].some(el=>el.textContent.includes('Comune')));
  await page.reload();await jump();
  await admin.waitFor({state:'attached'});assert.equal(await admin.count(),1);
  assert.equal(await legal.count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: both legal DOCG polygons + single administrative legend, visible colours only, click/close, other region, reload, Korean desktop/English mobile');
}finally{await browser.close();}

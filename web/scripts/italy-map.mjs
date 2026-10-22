// Local regression: navigation, shared labels, map details, languages and basemap persistence.
// OSM tiles are stubbed to avoid automated tile sweeps; verify real plan imagery manually.
// CHROME=<chrome-headless-shell> node web/scripts/italy-map.mjs http://127.0.0.1:8090
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const out='.tmp/shots/italy-map'; mkdirSync(out,{recursive:true});
const browser=await launch(),errors=[];
const regions=[
 ['barolo','바롤로','Barolo',[7.96,44.61],'DOCG','MGA'],
 ['barbaresco','바르바레스코','Barbaresco',[8.08,44.70],'DOCG','MGA'],
 ['chianti-classico','키안티 클라시코','Chianti Classico',[11.35,43.52],'DOCG','UGA'],
 ['etna','에트나','Etna',[15.04,37.80],'DOC','Contrada'],
];
try {
 for(const [width,height] of [[1440,1000],[390,844]]) for(const lang of ['ko','en']) {
  const mobile=width<600,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ZkAAAAASUVORK5CYII=','base64')}));
  await page.goto(`${base}/?debug&lang=${lang}`);
  await page.waitForFunction(()=>window.__map?.getLayer('region-origin-label'));
  const openNav=async()=>{if(mobile)await page.locator('.region-explore').click();};
  const closeNav=async()=>{if(mobile)await page.locator('.region-sheet').getByRole('button',{name:lang==='ko'?'닫기':'Close',exact:true}).click();};
  const goRegion=async(name)=>{
   await openNav();await page.getByRole('radio',{name,exact:true}).click();await closeNav();
   await page.waitForFunction(()=>!window.__map.isMoving());
  };
  // Common administrative overview is collected data, independent of the active wine region.
  await page.evaluate(()=>window.__map.jumpTo({center:[12.5,42],zoom:5.6}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['italy-context-label']}).some(f=>f.properties.name==='Toscana'));
  const context=await (await page.request.get(base+'/data/italy-context.geojson')).json();
  assert.equal(context.features.length,40);
  assert.ok(context.features.every(f=>f.properties.kind==='administrative_reference'));
  if(!mobile&&lang==='ko')await page.screenshot({path:`${out}/italy-common.png`});
  // Manual camera exploration must not hide Italy labels while Burgundy is selected.
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:10.5}),regions[0][3]);
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).some(f=>f.properties.regionId==='barolo'));
  await openNav();
  assert.equal(await page.getByRole('radio',{name:lang==='ko'?'부르고뉴':'Burgundy',exact:true}).getAttribute('aria-checked'),'true');
  await closeNav();
  for(const [id,ko,en,center,designation,geography] of regions) {
   await goRegion(lang==='ko'?ko:en);console.log('checking',width,lang,id);
   await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).some(f=>f.properties.regionId===id),id);
   const camera=await page.evaluate(()=>window.__map.getCenter().toArray());
   assert.ok(Math.abs(camera[0]-center[0])<.25&&Math.abs(camera[1]-center[1])<.25,`${id}: camera ${camera}`);
   assert.ok(await page.evaluate(()=>!!window.__map.getSource('world-imagery')),'region switch changed satellite');
   assert.equal(await page.locator('html').getAttribute('lang'),lang);
   assert.equal(await page.locator('.appellation-select').count(),0);
   assert.equal(await page.locator('.terrain-ctrl button').isDisabled(),false);
   const point=await page.evaluate(id=>{
    const m=window.__map,f=m.queryRenderedFeatures({layers:['region-origin-label']}).find(f=>f.properties.regionId===id);
    const p=m.project(f.geometry.coordinates); return {x:p.x,y:p.y};
   },id);
   await page.mouse.click(point.x,point.y);
   const panel=page.locator('.place');await panel.waitFor();
   assert.equal(await panel.locator('h2').innerText(),lang==='ko'?ko:en);
   await page.waitForFunction(name=>document.querySelector('input[type="search"]')?.value===name,lang==='ko'?ko:en);
   assert.equal(await page.locator('input[type="search"]').inputValue(),lang==='ko'?ko:en);
   assert.equal(await panel.locator('.origin-facts strong').nth(0).innerText(),designation);
   assert.equal(await panel.locator('.origin-facts strong').nth(1).innerText(),geography);
   assert.match(await panel.innerText(),lang==='ko'?/소유 경계|소유권/:/ownership/);
   if(lang==='en')assert.doesNotMatch(await panel.innerText(),/[가-힣]/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(id==='etna')await page.screenshot({path:`${out}/${width}-${lang}.png`});
   await panel.getByRole('button',{name:lang==='ko'?'닫기':'Close',exact:true}).click();
  }
  // The info action offers the same panel without needing a pointer hit on a label.
  await openNav();await page.getByRole('button',{name:lang==='ko'?'산지 정보':'Region information',exact:true}).click();
  await page.locator('.place .origin-facts').waitFor();
  await page.locator('.place-close').click();
  await page.getByRole('button',{name:lang==='ko'?'레이어':'Layers',exact:true}).click();
  await page.getByRole('radio',{name:lang==='ko'?'지도':'Map',exact:true}).click();
  await page.waitForFunction(()=>!!window.__map.getSource('italy-plan'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),'plan');
  await page.keyboard.press('Escape');
  await goRegion(lang==='ko'?'부르고뉴':'Burgundy');
  assert.ok(await page.evaluate(()=>!!window.__map.getSource('italy-plan')));
  await page.reload();
  await page.waitForFunction(()=>!!window.__map?.getSource('italy-plan'));
  assert.equal(await page.evaluate(()=>!!window.__map.getSource('world-imagery')),false);
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  await goRegion(lang==='ko'?'에트나':'Etna');
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).some(f=>f.properties.regionId==='etna'));
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 4 regions × desktop/mobile × ko/en, camera + shared labels + click/info details + close, plan persistence after reload (OSM tile responses stubbed)');
} finally {await browser.close();}

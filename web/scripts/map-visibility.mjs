// Local regression: vineyard control, metric producer cutoff, summary outlines and export recovery.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
import {selectRegion} from './region-navigation.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const out='.tmp/shots/map-visibility';mkdirSync(out,{recursive:true});
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[],fontErrors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/fonts/'))fontErrors.push(r.url());});
async function until(check,label){
 for(let i=0;i<120;i++){if(await check())return;await page.waitForTimeout(250);}
 assert.fail(label);
}
async function choose(query,type){
 const data=await(await page.request.get(base+'/api/search?q='+encodeURIComponent(query))).json();
 const entry=data.results.find(r=>(r.type??'climat')===type);assert.ok(entry,query);
 await page.locator('input[type=search]').fill(query);
 await page.getByRole('option').filter({hasText:entry.name}).first().click();
 return entry;
}
const selected=ids=>until(()=>page.evaluate(async ids=>{
 const m=window.__map,s=m?.getSource('selection-line');
 return !!s&&!m.isMoving()&&(await s.getData()).features.some(f=>ids.includes(f.properties?.id));
},ids),'selected geometry did not finish loading');
try{
 // Keep Alsace in frame throughout: an empty result must not just mean the dots are off-screen.
 await page.goto(base+'/?debug&lang=en&region=alsace');
 const catalog=await(await page.request.get(base+'/api/producers')).json();
 const alsace=catalog.filter(p=>p.region==='alsace'&&p.lonlat&&!p.estate).map(p=>p.id);
 assert.ok(alsace.length>0);
 async function overviewDots(expected,zoom=7){
  await page.waitForFunction(()=>window.__map?.getLayer('domaine-dot')&&!window.__map.isMoving());
  await page.evaluate(zoom=>{window.__map.jumpTo({center:[7.3,48.1],zoom,pitch:0});},zoom);
  await page.waitForFunction(expected=>{
   const m=window.__map;
   if(!m.getLayer('domaine-dot')||!m.isSourceLoaded('domaines')||m.isMoving())return false;
   const ids=new Set(m.queryRenderedFeatures({layers:['domaine-dot']}).map(f=>f.properties.id));
   return ids.size===expected.length&&expected.every(id=>ids.has(id));
  },expected);
 }
 await overviewDots(alsace);
 await overviewDots([],5);
 await overviewDots(alsace);
 await page.locator('.country-trigger').click();
 await page.locator('#region-options').getByText('France',{exact:true}).click();
 await page.keyboard.press('Escape');
 await overviewDots([],6.5);
 for(const name of ['Burgundy','Rhône','Champagne']){
  await selectRegion(page,name,false);
  await overviewDots([]);
 }
 await page.mouse.move(720,500);await page.mouse.down();
 await page.mouse.move(730,500,{steps:5});await page.mouse.up();
 await page.locator('.region-trigger').filter({hasText:'Alsace'}).waitFor();
 await overviewDots(alsace);
 console.log('PASS regional producer dots after country selection, region switches and manual pan');

 await page.goto(base+'/?debug&lang=ko');await page.waitForFunction(()=>!!window.__map);
 const rh=await(await page.request.get(base+'/api/rhone')).json();
 assert.equal(rh.outlines.features.length,rh.entries.filter(e=>e.bbox).length);
 assert.ok(rh.outlines.features.every(f=>f.properties.approx===true&&f.properties.meaning==='display-summary'&&f.properties.source_url&&f.geometry.type==='LineString'));
 const aoc=await choose('Vacqueyras','rh');await selected([aoc.id]);
 const geometry=await page.evaluate(async()=> (await window.__map.getSource('selection-line').getData()).features);
 assert.equal(geometry.length,1);assert.equal(geometry[0].geometry.type,'LineString');
 assert.ok(geometry[0].geometry.coordinates.length<300,'selected internal parcel paths leaked into exterior');
 assert.equal(await page.evaluate(async()=> (await window.__map.getSource('selection-area').getData()).features.length),0,'Rhône selection must not tint every parcel');
 await page.locator('.place').getByText('선택한 노란 외곽선은 분리된 인정 필지를 감싼 표시용 요약선입니다. 실제 인정 경계·식재·소유 경계가 아닙니다.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/rhone-selected.png'});
 await page.evaluate(()=>{window.__map.jumpTo({center:[5.2,44.08],zoom:9,pitch:0});});
 await page.waitForFunction(()=>window.__map.loaded() && window.__map.queryRenderedFeatures({layers:['rh-outline','rh-outline-casing']}).length===0);
 await page.evaluate(()=>window.__map.jumpTo({zoom:10.3}));
 await page.waitForFunction(()=>window.__map.getLayoutProperty('rh-outline','visibility')==='visible'&&window.__map.queryRenderedFeatures({layers:['rh-outline']}).length>0);
 assert.equal(await page.evaluate(()=>!!window.__map.getLayer('rh-outer-outline')),false,'summary outlines must not appear on unselected areas');
 await page.screenshot({path:out+'/rhone-overview.png'});
 console.log('PASS yellow selection exterior only, no parcel tint, and Rhône parcel strokes appear at detail zoom');

 const field=await choose('Roserock','vineyard');await selected([field.id,...(field.vineyards??[])]);
 await page.getByRole('button',{name:'레이어',exact:true}).click();
 const vineyards=page.getByRole('checkbox',{name:/포도밭 경계·위치/});
 await vineyards.uncheck();
 await page.waitForFunction(()=>window.__map.getLayoutProperty('vineyard-label','visibility')==='none');
 const grade=await page.evaluate(()=>window.__map.getLayoutProperty('ava-fill','visibility'));
 assert.equal(grade,'visible','vineyard toggle must not hide AVAs');
 const retained=await page.evaluate(async()=> (await window.__map.getSource('selection-line').getData()).features.length);
 assert.ok(retained>0,'vineyard switch cleared the selection');
 await vineyards.check();await page.keyboard.press('Escape');
 console.log('PASS vineyard toggle independent of grades and selected emphasis');

 await page.locator('.place-close').click();
 await page.evaluate(()=>{window.__map.jumpTo({center:[-123.12,45.04],zoom:12,pitch:0});});
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).length>0);
 await page.evaluate(()=>{window.__map.jumpTo({zoom:10});});
 await page.waitForFunction(()=>window.__map.isSourceLoaded('domaines')&&window.__map.queryRenderedFeatures({layers:['domaine-dot']}).length===0);
 for(const id of ['domaine-label','domaine-registration','chateau-dot','chateau-label'])
  assert.equal(await page.evaluate(id=>window.__map.getLayoutProperty(id,'visibility'),id),'none');

 const producer=await choose('Cristom','producer');
 await until(()=>page.evaluate(async name=>{
  const m=window.__map,s=m.getSource('pick');
  return !!s&&!m.isMoving()&&(await s.getData()).features[0]?.properties.name===name;
 },producer.name),'selected producer');
 await page.evaluate(()=>{window.__map.jumpTo({zoom:10});});
 await page.waitForFunction(()=>window.__map.isSourceLoaded('domaines')&&window.__map.queryRenderedFeatures({layers:['domaine-dot']}).length===0&&window.__map.queryRenderedFeatures({layers:['pick-point']}).length>0);
 console.log('PASS normal producer cutoff with selected marker retained');

 // A failed current style stays blocked; a genuinely rebuilt style must recover without reloading the page.
 await page.evaluate(()=>{window.__map.fire('error',{error:new Error('capture recovery regression')});});
 await page.locator('.export-ctrl button').click();await page.locator('.map-export [role=alert]').waitFor();
 await page.locator('.map-export header button').click();
 await page.evaluate(()=>{const m=window.__map;m.setStyle(m.getStyle(),{diff:false});});
 await page.waitForFunction(()=>window.__map.loaded()&&window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
 await page.locator('.export-ctrl button').click();await page.locator('.crop-stage').waitFor({timeout:30000});
 const colors=await page.locator('.export-preview canvas').evaluate(c=>{
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
  for(let i=0;i<pixels.length;i+=1600)seen.add(pixels[i]+','+pixels[i+1]+','+pixels[i+2]);
  return seen.size;
 });assert.ok(colors>20,'blank map export');
 const download=page.waitForEvent('download');await page.locator('.map-export footer button').click();
 const file=await download;await file.saveAs(out+'/export.png');
 assert.equal(readFileSync(await file.path()).toString('ascii',1,4),'PNG');
 await page.keyboard.press('Escape');console.log('PASS capture blocks active error, recovers after style reload and downloads real PNG');

 await page.getByRole('button',{name:'English',exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>document.documentElement.lang==='en');
 await page.evaluate(()=>{window.__map.jumpTo({zoom:10});});
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['pick-point']}).length>0);
 assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).length),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:out+'/mobile-selected.png'});
 await page.locator('.place-close').click();
 await page.getByRole('button',{name:'Layers',exact:true}).click();
 const mobileFields=page.getByRole('checkbox',{name:/Vineyard boundaries & locations/});
 await mobileFields.uncheck();
 await page.waitForFunction(()=>window.__map.getLayoutProperty('vineyard-label','visibility')==='none');
 await mobileFields.check();
 await page.keyboard.press('Escape');
 assert.deepEqual(fontErrors,[]);assert.deepEqual(errors,[]);
 console.log('PASS mobile EN, selected marker persistence and no missing glyphs');
}finally{await browser.close();}

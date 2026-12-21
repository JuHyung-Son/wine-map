// AVA boundary, selection, locale and terrain regression. Local by default.
import { selectRegion, switchInDrawer } from './region-navigation.mjs';
import { launch } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const browser=await launch();
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
page.on('pageerror', e=>errors.push(e.message));
page.on('response', r=>{ if(r.url().includes('/tiles/ava-terrain-') && r.status()>=400) errors.push(`${r.status()} ${r.url()}`); });
mkdirSync('.tmp/shots',{recursive:true});
try {
 await page.goto(base+'/?debug');
 await page.waitForFunction(()=>window.__map?.loaded());
 const index=await (await page.request.get(base+'/api/avas')).json();
 assert.equal(index.entries.length,30);
 for(const query of ['Oakville','나파']) {
  const results=await (await page.request.get(base+'/api/search?q='+encodeURIComponent(query))).json();
  assert.ok(results.results.some(r=>r.type==='ava'),'AVA search: '+query);
 }
 for(const [region,label,count,name] of [['napa','나파 밸리',18,'Oakville'],['willamette','오리건 · 윌래밋 밸리',12,'Dundee Hills']]) {
  await selectRegion(page,label,false);
  await page.waitForFunction(region=>window.__map?.queryRenderedFeatures({layers:['ava-fill']}).some(f=>f.properties.region===region),region);
  assert.equal(await page.locator('.appellation-select optgroup option').count(),count);
  const hierarchy=await page.evaluate(()=>{
   const m=window.__map;
   return {parent:m.getLayer('ava-parent-label').maxzoom,child:m.getLayer('ava-label').minzoom,filter:m.getFilter('ava-label'),colors:m.getPaintProperty('ava-region-fill','fill-color')};
  });
  await page.waitForFunction(()=>{
   const m=window.__map;
   return !m.isMoving() && m.queryRenderedFeatures({layers:['ava-parent-label']}).length===1;
  });
  assert.equal(hierarchy.parent,10.5);
  assert.equal(hierarchy.child,8);
  assert.ok(JSON.stringify(hierarchy.filter).includes('"!"'));
  assert.ok(JSON.stringify(hierarchy.colors).includes(region==='napa'?'#b46149':'#a35e71'));
  const entry=index.entries.find(e=>e.name===name);
  await page.locator('.appellation-select').selectOption(entry.id);
  await page.getByRole('heading',{name,exact:true}).waitFor();
  await page.waitForFunction(()=>window.__map.isSourceLoaded('ava')&&!window.__map.isMoving());
  await page.waitForFunction(id=>window.__map.getFilter('ava-pick').flat(Infinity).includes(id),entry.id,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__map.getLayer('ava-hover').type),'line');
  const visible=await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['ava-fill']}).length);
  assert.ok(visible>0,'visible AVA polygons');
  await page.getByRole('button',{name:'레이어',exact:true}).click();
  await page.getByRole('radio',{name:'지도',exact:true}).click();
  await page.waitForFunction(()=>window.__map.getStyle().sources.usgs.tiles[0].includes('us-topo'));
  await page.getByRole('radio',{name:'위성',exact:true}).click();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.__map.getStyle().sources.usgs.tiles[0].includes('us-imagery'));
  await page.getByRole('button',{name:'English',exact:true}).click();
  assert.ok(!(await page.locator('.place').innerText()).match(/[가-힣]/),'English AVA panel');
  await page.getByRole('button',{name:'한국어',exact:true}).click();
  await page.getByRole('button',{name:'☆ 저장',exact:true}).click();
  assert.ok(await page.getByRole('button',{name:'★ 저장됨',exact:true}).isVisible());
  if(index.terrain_regions) {
   await page.locator('.terrain-ctrl button').click();
   await page.waitForFunction(()=>window.__map.getTerrain() && window.__map.getPitch()>40);
   await page.waitForFunction(()=>window.__map.queryTerrainElevation(window.__map.getCenter())>0);
   await page.waitForFunction(()=>window.__map.areTilesLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
   await page.screenshot({path:`.tmp/shots/ava-${region}-3d.png`});
   await page.locator('.terrain-ctrl button').click();
   await page.waitForFunction(()=>!window.__map.isMoving()&&window.__map.getPitch()===0);
  }
  await page.screenshot({path:`.tmp/shots/ava-${region}.png`});
  await page.getByRole('button',{name:'닫기',exact:true}).first().click();
  const point=await page.evaluate(id=>{
   const m=window.__map;
   for(let y=180;y<700;y+=25) for(let x=450;x<1100;x+=25) {
    const features=m.queryRenderedFeatures([x,y],{layers:['ava-fill']});
    features.sort((a,b)=>b.properties.s-a.properties.s);
    if(features[0]?.properties.id===id && !m.queryRenderedFeatures([x,y],{layers:['vineyard-fill']}).length) return {x,y};
   }
  },entry.id);
  assert.ok(point,'clickable AVA interior');
  await page.mouse.click(point.x,point.y);
  await page.getByRole('heading',{name,exact:true}).waitFor();
  await page.getByRole('button',{name:'닫기',exact:true}).first().click();
 }
 await page.setViewportSize({width:390,height:844});
 await page.getByRole('button',{name:/지역 탐색/}).click();
 await switchInDrawer(page, '나파 밸리');
 await page.waitForFunction(()=>!window.__map.isMoving()&&window.__map.areTilesLoaded());
 const segments=await page.locator('.drawer-search input').boundingBox();
 const language=await page.locator('.language-switcher').boundingBox();
 assert.ok(language.y+language.height<=segments.y,'region selector does not overlap language control');
 await page.locator('.drawer-back').click();
 assert.equal(await page.locator('.drawer-regions .drawer-options button').count(),26);
 await page.keyboard.press('Escape');
 await page.screenshot({path:'.tmp/shots/ava-mobile.png'});
 await page.goto(base+'/?debug&lang=en&kind=ava&id=ava-9-134');
 await page.getByRole('heading',{name:'Oakville',exact:true}).waitFor();
 await page.waitForFunction(()=>window.__map.getFilter('ava-pick').flat(Infinity).includes('ava-9-134'));
 assert.ok(!(await page.locator('.place').innerText()).match(/[가-힣]/));
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 assert.equal(overflow,false,'no page horizontal overflow');
 await page.getByRole('button',{name:'Close',exact:true}).first().click();
 await selectRegion(page, 'Burgundy', true);
 await page.waitForFunction(()=>window.__map.isStyleLoaded()&&!window.__map.getStyle().sources.usgs);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({entries:index.entries.length,terrain:!!index.terrain_regions,errors,screenshots:'.tmp/shots/ava-*.png'}));
} finally {await browser.close();}

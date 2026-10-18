// Full Rhône catalog, map selection, missing boundaries, mobile and region regressions.
import { launch } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const base=process.argv[2] ?? 'http://127.0.0.1:8090';
const out=process.argv[3] ?? '.tmp/shots';
await mkdir(out,{recursive:true});
const browser=await launch();
try {
 for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
  const page=await browser.newPage({viewport});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=> { if(m.type()==='error' && !m.text().startsWith('Failed to load resource'))errors.push(m.text()); });
  await page.goto(`${base}/?debug`);
  await page.waitForFunction(()=>!!window.__map,null,{timeout:30000});
  await page.getByRole('radio',{name:'론',exact:true}).click();
  const choose=page.getByLabel('론 AOC 선택');
  await choose.waitFor();
  assert.equal(await page.locator(".terrain-ctrl button").isDisabled(),false);
  assert.equal(await choose.locator('option').count(),55);
  await choose.selectOption('rh-1341');
  await page.getByRole('heading',{name:'Côte-Rôtie',exact:true}).waitFor();
  await page.waitForFunction(()=>{const m=window.__map;return !m.isMoving() && m.queryRenderedFeatures({layers:['rh-fill']}).length>0;},null,{timeout:60000});
  await page.waitForFunction(()=>window.__map.getFilter('rh-pick')?.at(-1)?.[1]?.[0]==='rh-1341',null,{timeout:60000});
  await page.getByRole('heading',{name:'지형',exact:true}).waitFor();
  await page.getByRole('heading',{name:'지표 지질',exact:true}).waitFor();
  const index=await (await page.request.get(`${base}/api/rhone`)).json();
  assert.equal(index.entries.filter(e=>e.terrain?.samples>0).length,52);
  assert(index.lieuxdits.length>1000);
  if(viewport.width>1000) {
    await page.locator('.terrain-ctrl button').click();
    await page.waitForFunction(()=>window.__map.getPitch()>40 && !!window.__map.getTerrain(),null,{timeout:30000});
    await page.waitForFunction(()=>{const z=window.__map.queryTerrainElevation([4.81,45.49]);return z>100;},null,{timeout:60000});
    await page.screenshot({path:`${out}/rhone-3d.png`});
    await page.locator('.terrain-ctrl button').click();
    const profile=await (await page.request.get(`${base}/api/profile?from=4.827,45.077&to=4.857,45.077&n=200`)).json();
    assert(profile.points.length>150);
    assert(profile.segments.some(s=>s.kind==='rh' && s.category==='cru'));
  }
  await page.screenshot({path:`${out}/rhone-${viewport.width}.png`});
  await page.locator('.place-close').click();
  await choose.selectOption('rh-ducheduzes');
  await page.getByText('공개 INAO 데이터에 필지 경계가 제공되지 않았습니다.',{exact:false}).waitFor();
  assert.equal(await page.locator('.place .action').count(),0);
  await page.locator('.place-close').click();
  await page.getByPlaceholder('밭·생산자·뀌베·라벨 검색').fill('Visan');
  await page.locator('#search-results [role="option"] button').filter({hasText:'Côtes du Rhône Villages Visan'}).click();
  await page.getByRole('heading',{name:'Côtes du Rhône Villages Visan',exact:true}).waitFor();
  await page.locator('.place-close').click();
  // Every feature remains searchable, including entries with no geometry.
  for(const term of ['코트 로티','Visan','Laudun']) {
    const res=await page.request.get(`${base}/api/search?q=${encodeURIComponent(term)}`);
    const data=await res.json();assert(data.results.some(x=>x.type==='rh'),`${term}: ${JSON.stringify(data)}`);
  }
  for(const name of ['보르도','부르고뉴','론']) {
    await page.getByRole('radio',{name,exact:true}).click();
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),"horizontal overflow");
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('Rhône: desktop/mobile catalog, selection, missing geometry, search and region switching passed');
} finally {await browser.close();}

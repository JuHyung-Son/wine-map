import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
const browser = await launch();
const errors = [];
const page = await browser.newPage({viewport:{width:1280,height:850}, reducedMotion:'reduce'});
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(30000);
const country = page.locator('.country-trigger');
const region = page.locator('.region-trigger');
const menu = page.locator('#region-options');
const ready = () => page.waitForFunction(() => window.__map?.getLayer('region-origin-label'));
try {
  for (const [lang, italy, barolo] of [['en','Italy','Barolo'],['ko','이탈리아','바롤로'],['ja','イタリア','Barolo']]) {
    await page.goto(base+'/?debug&lang='+lang);
    await ready();
    if (lang==='en') {
      const {regions} = JSON.parse(readFileSync(new URL('../../docs/feature-map.json',import.meta.url)));
      const seen = [];
      for (const name of ['France','Spain','United States','Australia','Italy']) {
        await country.click();
        await menu.getByText(name,{exact:true}).click();
        await page.waitForFunction(()=>!window.__map.isMoving() && window.__map.getZoom()<7);
        const labels = await menu.locator('button').allTextContents();
        assert(labels.length>0);
        for (const label of labels) {
          const {box} = regions.find(r=>r.label_en===label);
          assert(await page.evaluate(([w,s,e,n])=>{
            const bounds = window.__map.getBounds();
            return bounds.contains([w,s]) && bounds.contains([e,n]);
          },box),name+' must frame '+label);
        }
        seen.push(...labels);
      }
      assert.deepEqual(seen.sort(),regions.map(r=>r.label_en).sort());
      await page.keyboard.press('Escape');
    }
    await country.press('Enter');
    await menu.getByText(italy,{exact:true}).click();
    await menu.getByText(barolo,{exact:true}).waitFor();
    assert.equal(await menu.locator('button').count(),4);
    assert.equal(await region.getAttribute('aria-expanded'),'true');
    await page.waitForFunction(() => {
      const m=window.__map;
      return !m.isMoving() && m.getZoom()<7 && [[7.88,44.69],[15.25,37.56]].every(p=>m.getBounds().contains(p));
    });
    assert.equal(await country.textContent(),italy);
    if (lang==='en') {
      await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).length>0);
      await page.screenshot({path:'.tmp/country.png'});
    }
    await menu.getByText(barolo,{exact:true}).press('Enter');
    await page.waitForFunction(()=>window.__map.getZoom()>9 && window.__map.getBounds().contains([7.96,44.61]));
    assert.equal(await region.textContent(),barolo);
    assert.equal(await menu.count(),0);
    await region.press('ArrowDown');
    await page.keyboard.press('Escape');
    assert.equal(await menu.count(),0);
    await page.setViewportSize({width:390,height:844});
    await page.locator('.region-explore').click();
    await page.locator('.drawer-back').click();
    const groups=page.locator('.drawer-regions details');
    assert.equal(await groups.count(),5);
    const expanded=page.locator('.drawer-regions details[open] summary');
    assert.equal(await expanded.innerText(),italy+' (4)');
    await groups.first().locator('summary').click();
    assert.match(await expanded.innerText(),/\(14\)$/);
    await groups.first().locator('button').first().click();
    await page.locator('.drawer-back').click();
    assert.match(await expanded.innerText(),/\(14\)$/);
    await page.setViewportSize({width:1280,height:850});
    console.log(lang,'desktop and mobile OK');
  }
  const scene = {
    v:1, region:'burgundy', basemap:'satellite', analysis:'slope',
    layers:{grades:false,vineyards:true,lieuxdits:true,soil:true,soilOpacity:0.4,hydro:false,terroir:false,domaines:true,crus:true},
    sunlight:{date:'0321',minutes:570}, legend:{boundary:'outline',parents:false,hidden:[]},
  };
  let release;
  const gate = new Promise(resolve=>{ release=resolve; });
  await page.route('**/api/avas',async route=>{ await gate; await route.continue(); });
  const shares=[];
  await page.route('**/api/shares',route=>{
    shares.push(route.request().postDataJSON().query);
    return route.fulfill({json:{id:'Abcd1234Abcd1234'}});
  });
  await page.addInitScript(() => Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copied=url;}}}));
  await page.goto(base+'/?debug&lang=en&terrain=1&view=4.86,47.12,10,12,42&scene='+encodeURIComponent(JSON.stringify(scene)));
  await ready();
  await page.waitForFunction(()=>window.__map.getLayer('sunlight-hillshade') && window.__map.getTerrain());
  await page.evaluate(()=>{
    const m=window.__map;
    window.flights=0;
    m.on('movestart',e=>{ if(!e.originalEvent) window.flights++; });
  });
  let direction;
  for (const [id,label,center,dem] of [
    ['barolo','Barolo',[7.96,44.61],'italy-terrain'],
    ['rioja','Rioja',[-2.55,42.46],'rioja-terrain'],
    ['napa','Napa Valley',[-122.23,38.4],'ava-terrain-napa'],
    ['barossa','Barossa',[139,-34.5],'barossa-terrain'],
    ['bordeaux','Bordeaux',[-0.5,45],'france-terrain'],
  ]) {
    const previous = await region.textContent();
    await page.evaluate(center=>window.__map.jumpTo({center,zoom:10,pitch:42,bearing:12}),center);
    assert.equal(await region.textContent(),previous,'programmatic navigation');
    const before=await page.evaluate(()=>window.flights);
    await page.mouse.move(640,425);
    await page.mouse.down();
    await page.mouse.move(650,425,{steps:5});
    await page.mouse.up();
    await page.waitForFunction(label=>document.querySelector('.region-trigger')?.textContent===label,label);
    console.log('drag',id);
    if (id==='napa') {
      assert.equal(await country.textContent(),'United States');
      assert.equal(await page.evaluate(()=>window.__map.getPitch()),42);
      release();
    }
    await page.waitForFunction(dem=>{
      const m=window.__map;
      return !m.isMoving() && m.getTerrain() && m.getStyle().sources.terrain.tiles[0].includes(dem) && !!m.getLayer('sunlight-hillshade');
    },dem);
    const angle=await page.evaluate(()=>window.__map.getPaintProperty('sunlight-hillshade','hillshade-illumination-direction'));
    assert.equal(typeof angle,'number');
    assert.notEqual(angle,direction,'new latitude updates solar direction');
    direction=angle;
    if (id==='napa' || id==='bordeaux') await page.locator('.appellation-select optgroup option').first().waitFor({state:'attached'});
    assert.equal(await page.evaluate(()=>window.flights),before,'no forced movement');
    await page.evaluate(()=>{window.copied=null;});
    await page.locator('.quick-ctrl button').last().click();
    await page.waitForFunction(()=>window.copied);
    assert.equal(await page.evaluate(()=>window.copied),base+'/s/Abcd1234Abcd1234');
    assert.equal(shares.length,1);
    const params=new URL(shares.pop(),base).searchParams;
    assert.deepEqual(JSON.parse(params.get('scene')),{...scene,region:id,analysis:'none'});
    assert.equal(params.get('terrain'),'1');
    const [lng,lat,zoom,bearing,pitch]=params.get('view').split(',').map(Number);
    assert(Math.abs(lng-center[0])<0.08 && Math.abs(lat-center[1])<0.08);
    assert(Math.abs(zoom-10)<0.01);
    assert.deepEqual([bearing,pitch],[12,42]);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }

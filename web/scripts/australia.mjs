import assert from 'node:assert/strict';
import {launch} from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname, '127.0.0.1');
const regions = [
  ['barossa', 'Barossa', ['Barossa Valley','Eden Valley','High Eden']],
  ['adelaide-hills', 'Adelaide Hills', ['Lenswood','Piccadilly Valley']],
  ['hunter', 'Hunter', ['Pokolbin','Broke Fordwich','Upper Hunter Valley']],
  ['mclaren-vale', 'McLaren Vale', [], [138.55,-35.2]],
  ['margaret-river', 'Margaret River', [], [115.1,-33.95]],
  ['yarra-valley', 'Yarra Valley', [], [145.45,-37.7]],
  ['tasmania', 'Tasmania', [], [146.6,-41.9]],
];
const browser = await launch();
try {
  for (const [lang, width, background] of [['en',1440,'satellite'],['ko',390,'atlas'],['ja',390,'satellite']]) {
    const page = await browser.newPage({viewport:{width,height:880},isMobile:width<600});
    const terrain = new Set(), errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('response', r=>{
      const match = new URL(r.url()).pathname.match(/^\/tiles\/(.+)-terrain\/\d+\/\d+\/\d+\.png$/);
      if (match && r.status()===200) terrain.add(match[1]);
    });
    page.setDefaultTimeout(45000);
    await page.addInitScript(b=>{
      if (!localStorage.getItem('winegis.basemap')) localStorage.setItem('winegis.basemap',b);
    },background);
    const idle = () => page.waitForFunction(() => {
      const map = window.__map;
      return map?.getLayer('hunter-boundary-fill') && map.loaded() && !map.isMoving() && map.areTilesLoaded();
    });
    const rendered = layer => page.evaluate(id=>window.__map.queryRenderedFeatures({layers:[id]}).map(f=>f.properties.name),layer);
    for (const [id,name,units,center] of regions) {
      await page.goto(base+'/?debug&region='+id+'&lang='+lang);
      await idle();
      const prefix = id+'-subregions-geography-';
      if (units.length) {
        const label = prefix+'label';
        await page.waitForFunction(({layer,names})=>{
          const labels = window.__map.queryRenderedFeatures({layers:[layer]}).map(f=>f.properties.name);
          return names.every(name=>labels.includes(name));
        },{layer:label,names:units});
        await idle();
        assert.deepEqual(new Set(await rendered(label)),new Set(units));
        assert.deepEqual(new Set(await rendered(prefix+'fill')),new Set(units));
      } else {
        await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['region-origin-label']})
          .some(f=>f.properties.regionId===id && f.properties.designation==='GI'),id);
        assert.deepEqual(await rendered(id+'-boundary-label'),[]);
        assert.equal(await page.evaluate(id=>!!window.__map.getLayer(id),prefix+'fill'),false);
      }
      console.log(lang,id,units.length ? await rendered(prefix+'label') : await rendered('region-origin-label'));
      await page.screenshot({path:'.tmp/'+id+'-'+lang+'.png'});
      assert.ok((await rendered(id+'-boundary-outline')).includes(name));
      if (id==='tasmania') {
        // The statewide GI fits below z7 even on desktop; keep its islands in view.
        assert.ok(await page.evaluate(()=> {
          const bounds = window.__map.getBounds();
          return bounds.contains([144,-39.9]) && bounds.contains([148.1,-40]) && bounds.contains([146.8,-43.6]);
        }));
      }
      if (width<600) continue;
      if (id==='barossa') {
        await page.evaluate(()=>window.__map.jumpTo({center:[138.81,-34.92],zoom:11}));
        await idle();
        assert.ok((await rendered('adelaide-hills-subregions-geography-fill')).includes('Lenswood'));
        await page.evaluate(()=>window.__map.jumpTo({center:[138.55,-35.2],zoom:10}));
        await idle();
        assert.ok((await rendered('mclaren-vale-boundary-fill')).includes('McLaren Vale'));
        await page.evaluate(()=>window.__map.jumpTo({center:[145.45,-37.7],zoom:10}));
        await idle();
        assert.ok((await rendered('yarra-valley-boundary-fill')).includes('Yarra Valley'));
        await page.evaluate(()=>window.__map.jumpTo({center:[146.6,-41.9],zoom:8}));
        await idle();
        assert.ok((await rendered('tasmania-boundary-fill')).includes('Tasmania'));
        await page.evaluate(()=>window.__map.jumpTo({center:[139,-34.56],zoom:10}));
        await idle();
      }
      const target = units.at(-1) ?? name;
      const point = center ?? await page.evaluate(({layer,target})=>window.__map.queryRenderedFeatures({layers:[layer]})
        .find(f=>f.properties.name===target).geometry.coordinates,{layer:prefix+'label',target});
      await page.evaluate(center=>window.__map.jumpTo({center,zoom:12}),point);
      await idle();
      const {x,y} = await page.evaluate(c=>window.__map.project(c),point);
      await page.mouse.click(x,y);
      await page.locator('.place h2').first().waitFor();
      assert.equal(await page.locator('.place h2').first().innerText(),target);
      await page.locator('.place-close').click();
      await idle();
      if (id==='adelaide-hills' || id==='mclaren-vale') {
        const layer = id+'-geology';
        assert.equal((await rendered(layer)).length,0);
        await page.locator('.layer-tile:visible').click();
        const soil = page.getByRole('checkbox',{name:/Soil/});
        await soil.check();
        await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:[id]}).length>0,layer);
        await idle();
        assert.match(await page.locator('.maplibregl-ctrl-attrib').textContent(),/SARIG/);
        await page.getByRole('slider',{name:'Soil layer opacity'}).press('ArrowLeft');
        await page.waitForFunction(id=>window.__map.getPaintProperty(id,'fill-opacity')<0.6,layer);
        await page.screenshot({path:'.tmp/'+id+'-geology.png'});
        await soil.uncheck();
        await idle();
        assert.equal((await rendered(layer)).length,0);
        await page.locator('.layer-tile:visible').click();
      }
      await page.click('.terrain-ctrl button');
      await page.waitForFunction(()=>window.__map.getTerrain()?.source==='terrain' && window.__map.getPitch()>20);
      await idle();
      assert.ok(terrain.has(id),id);
      if (id==='hunter' || id==='margaret-river' || id==='tasmania') {
        await page.click('.terrain-ctrl button');
        await idle();
        await page.locator('.region-seg').getByRole('radio',{name:'Barossa',exact:true}).click();
        await page.waitForFunction(()=>Math.abs(window.__map.getCenter().lng-139)<0.5);
        await idle();
        assert.ok((await rendered('barossa-boundary-outline')).includes('Barossa'));
      }
    }
    await page.reload();
    await idle();
    assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),background);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }

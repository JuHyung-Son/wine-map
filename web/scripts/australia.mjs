import assert from 'node:assert/strict';
import {launch} from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname, '127.0.0.1');
const regions = [
  ['barossa', 'Barossa', ['Barossa Valley','Eden Valley','High Eden']],
  ['adelaide-hills', 'Adelaide Hills', ['Lenswood','Piccadilly Valley']],
  ['hunter', 'Hunter', ['Pokolbin','Broke Fordwich','Upper Hunter Valley']],
];
const browser = await launch();
try {
  for (const [lang, width, background] of [['en',1440,'satellite'],['ko',390,'plan'],['ja',390,'satellite']]) {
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
    for (const [id,name,units] of regions) {
      await page.goto(base+'/?debug&region='+id+'&lang='+lang);
      await idle();
      const prefix = id+'-subregions-geography-';
      await page.waitForFunction(({layer,names})=>{
        const labels = window.__map.queryRenderedFeatures({layers:[layer]}).map(f=>f.properties.name);
        return names.every(name=>labels.includes(name));
      },{layer:prefix+'label',names:units});
      await idle();
      assert.deepEqual(new Set(await rendered(prefix+'label')),new Set(units));
      console.log(lang,id,await rendered(prefix+'label'));
      await page.screenshot({path:'.tmp/'+id+'-'+lang+'.png'});
      assert.ok((await rendered(id+'-boundary-outline')).includes(name));
      assert.deepEqual(new Set(await rendered(prefix+'fill')),new Set(units));
      if (width<600) continue;
      if (id==='barossa') {
        await page.evaluate(()=>window.__map.jumpTo({center:[138.81,-34.92],zoom:11}));
        await idle();
        assert.ok((await rendered('adelaide-hills-subregions-geography-fill')).includes('Lenswood'));
        await page.evaluate(()=>window.__map.jumpTo({center:[139,-34.56],zoom:10}));
        await idle();
      }
      const target = units.at(-1);
      const point = await page.evaluate(({layer,target})=>window.__map.queryRenderedFeatures({layers:[layer]})
        .find(f=>f.properties.name===target).geometry.coordinates,{layer:prefix+'label',target});
      await page.evaluate(center=>window.__map.jumpTo({center,zoom:12}),point);
      await idle();
      const {x,y} = await page.evaluate(c=>window.__map.project(c),point);
      await page.mouse.click(x,y);
      await page.locator('.place h2').first().waitFor();
      assert.equal(await page.locator('.place h2').first().innerText(),target);
      await page.locator('.place-close').click();
      await idle();
      if (id==='adelaide-hills') {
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
        await page.screenshot({path:'.tmp/adelaide-geology.png'});
        await soil.uncheck();
        await idle();
        assert.equal((await rendered(layer)).length,0);
        await page.locator('.layer-tile:visible').click();
      }
      await page.click('.terrain-ctrl button');
      await page.waitForFunction(()=>window.__map.getTerrain()?.source==='terrain' && window.__map.getPitch()>20);
      await idle();
      assert.ok(terrain.has(id),id);
      if (id==='hunter') {
        await page.click('.terrain-ctrl button');
        await idle();
        await page.locator('.region-seg').getByRole('radio',{name:'Barossa',exact:true}).click();
        await page.waitForFunction(()=>window.__map.getCenter().lng<140);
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

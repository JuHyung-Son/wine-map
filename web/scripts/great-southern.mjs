import assert from 'node:assert/strict';
import {launch} from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname, '127.0.0.1');
const names = ['Albany','Denmark','Frankland River','Mount Barker','Porongurup'];
const prefix = 'great-southern-subregions-geography-';
const cellar = [117.302386,-34.937485];
const browser = await launch();
try {
  for (const [width, lang, background] of [[1440,'en','satellite'],[390,'ko','atlas'],[390,'ja','satellite']]) {
    const page = await browser.newPage({viewport:{width,height:880},isMobile:width<600});
    const errors = [], tiles = new Set();
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', msg=>{ if (msg.type()==='error') errors.push(msg.text()); });
    page.on('response', r=>{
      const path = new URL(r.url()).pathname;
      if (r.status()>=400) errors.push(path+' '+r.status());
      if (r.status()===200) tiles.add(path.split('/').slice(0,-3).join('/'));
    });
    page.setDefaultTimeout(45000);
    await page.addInitScript(b=>{if (!localStorage.getItem('winegis.basemap')) localStorage.setItem('winegis.basemap',b);},background);
    const idle = () => page.waitForFunction(() => {
      const map = window.__map;
      return map?.getLayer('great-southern-boundary-fill') && map.loaded() && !map.isMoving() && map.areTilesLoaded();
    });
    const rendered = layer => page.evaluate(id=>window.__map.queryRenderedFeatures({layers:[id]}).map(f=>f.properties.name), layer);
    const click = async coords => {
      const {x,y} = await page.evaluate(c=>window.__map.project(c),coords);
      await page.mouse.click(x,y);
    };
    try {
      await page.goto(base+'/?debug&region=great-southern&lang='+lang);
      await idle();
      await page.waitForFunction(layer => window.__map.queryRenderedFeatures({layers:[layer]}).length >= 5, prefix+'label');
      console.log(lang, background, await rendered(prefix+'label'), errors);
      await page.screenshot({path:'.tmp/great-southern-'+lang+'.png'});
      assert.deepEqual(new Set(await rendered(prefix+'fill')), new Set(names));
      assert.ok((await rendered('great-southern-boundary-outline')).includes('Great Southern'));
      assert.ok(await page.evaluate(id=>!!window.__map.getSource(id),background==='atlas'?'atlas-dem':'world-imagery'));
      assert.deepEqual(new Set(await rendered(prefix+'label')), new Set(names));
      if (width===1440) {
        for (const name of names) {
          const center = await page.evaluate(({layer,name})=>window.__map.queryRenderedFeatures({layers:[layer]}).find(f=>f.properties.name===name).geometry.coordinates, {layer:prefix+'label',name});
          await click(center);
          await page.getByRole('heading',{name,exact:true}).waitFor();
          const url = 'https://singlefilewines.com/pages/'+name.toLowerCase().replaceAll(' ','-');
          await page.locator('.place .section-fold summary').click();
          await page.locator('.place a[href="'+url+'"]').waitFor();
          await page.locator('.place-close').click();
          await idle();
        }
      }
      await page.evaluate(center=>window.__map.jumpTo({center,zoom:13}),cellar);
      await idle();
      assert.ok((await rendered('domaine-dot')).includes('Singlefile Wines Cellar Door'));
      await click(cellar);
      await page.locator('.place').getByText('Singlefile Wines Cellar Door',{exact:true}).first().waitFor();
      assert.match(await page.locator('.place').textContent(),/90 Walter Road, Denmark WA 6333/);
      await page.screenshot({path:'.tmp/cellar-'+lang+'.png'});
      await page.locator('.place-close').click();
      if (width===1440) {
        await page.click('.terrain-ctrl button');
        await page.waitForFunction(()=>window.__map.getTerrain()?.source==='terrain' && window.__map.getPitch()>20);
        await idle();
        assert.ok(tiles.has('/tiles/great-southern-terrain'));
        await page.screenshot({path:'.tmp/terrain-au.png'});
        await page.click('.terrain-ctrl button');
        await idle();
        for (const name of ['Rioja','Great Southern']) {
          await page.locator('.region-seg').getByRole('radio',{name,exact:true}).click();
          await page.waitForFunction(name=>name==='Rioja'?window.__map.getCenter().lng<0:window.__map.getCenter().lng>116,name);
          await idle();
        }
      }
      await page.reload();
      await idle();
      assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),background);
      assert.equal(await page.evaluate(()=>window.__map.getCenter().lng>116),true);
      assert.deepEqual(errors,[]);
      console.log(lang,'OK');
    } finally {
      if (errors.length) console.error(errors);
      await page.close();
    }
  }
} finally {
  await browser.close();
}

// From the repo root: CHROME=... node web/scripts/galicia.mjs http://127.0.0.1:8090
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8090';
assert.equal(new URL(base).hostname, '127.0.0.1', 'local verification only');
const out = '.tmp/shots/galicia';
await mkdir(out, {recursive:true});
const dos = ['Rías Baixas', 'Ribeira Sacra', 'Ribeiro', 'Valdeorras', 'Monterrei'];
const zones = ['Val do Salnés', 'Condado do Tea', 'O Rosal', 'Ribeira do Ulla', 'Soutomaior',
  'Ribeiras do Miño', 'Amandi', 'Ribeiras do Sil', 'Chantada', 'Quiroga-Bibei'];
const boundary = 'galicia-boundary', geography = 'galicia-subzones-geography';
const notes = {en:'Expert notes', ko:'전문가 노트', ja:'専門家の解説'};

async function overview(page, basemap) {
  await page.waitForFunction(({boundary, geography, basemap}) => {
    const m = window.__map;
    return m?.getLayer(geography+'-label') && !m.isMoving() &&
      m.isSourceLoaded(basemap === 'plan' ? 'galicia-plan' : 'world-imagery') &&
      m.isSourceLoaded(boundary) && m.isSourceLoaded('galicia-subzones') &&
      m.queryRenderedFeatures({layers:[boundary+'-label']}).length && m.loaded();
  }, {boundary, geography, basemap}, {timeout:90000});
  for (const [prefix, names] of [[boundary,dos], [geography,zones]]) {
    for (const suffix of ['fill','outline','label']) {
      const id = prefix+'-'+suffix;
      const rendered = await page.evaluate(id => window.__map.queryRenderedFeatures({layers:[id]}).map(f=>f.properties.name),id);
      assert.deepEqual(new Set(rendered), new Set(names), id+' before selection: '+rendered.join(', '));
    }
  }
  const legend = await page.locator('.legends').textContent();
  const attribution = await page.locator('.maplibregl-ctrl-attrib-inner').textContent();
  for (const name of dos) assert.ok(legend.includes(name), name);
  for (const credit of ['Expert notes & subzone outlines: Simone Popov & Ben Baranowski (b2w.wine)',
    'Rías Baixas DO outline: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014']) {
    assert.ok(legend.includes(credit) && attribution.includes(credit), credit);
  }
}

async function selectLabel(page, layer, name) {
  const point = await page.evaluate(({layer, name})=>{
    const m = window.__map;
    const f = m.queryRenderedFeatures({layers:[layer]}).find(f=>f.properties.name===name);
    if (!f) throw Error('Label not visible: '+name);
    const {x,y} = m.project(f.geometry.coordinates);
    if (document.elementFromPoint(x,y)!==m.getCanvas()) throw Error('Label obscured: '+name);
    return {x,y};
  },{layer:layer+'-label',name});
  await page.mouse.click(point.x,point.y);
  await page.getByRole('heading',{level:2,name,exact:true}).waitFor();
}

async function verifyPick(page, layer, name) {
  await page.waitForFunction(({layer,name}) => window.__map.queryRenderedFeatures({layers:[layer+'-pick']})
    .some(f=>f.properties.name===name), {layer,name});
}

async function verifyNote(page, lang) {
  const note = page.locator('.place .expert-note');
  assert.equal(await note.locator('h3').innerText(), notes[lang]);
  assert.equal(await note.locator('a').getAttribute('href'), 'https://b2w.wine');
  assert.match(await note.locator('p').innerText(), {ko:/[가-힣]/,ja:/[ぁ-ん]/,en:/[a-z]/}[lang]);
  if (lang!=='ko') assert.doesNotMatch(await page.locator('.place').innerText(), /[가-힣]/);
}

const browser = await launch();
try {
  for (const width of [1440,390]) for (const lang of ['en','ko','ja']) {
    const mobile = width < 600;
    const basemap = lang === (mobile?'ko':'ja') ? 'plan' : 'satellite';
    const page = await browser.newPage({viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('response', response=>{
      const path = new URL(response.url()).pathname;
      if (response.status()>=400 && (path.startsWith('/data/galicia-') || path.startsWith('/ign/maps/galicia-'))) {
        errors.push(path+' '+response.status());
      }
    });
    await page.addInitScript(base=>{if (!localStorage.getItem('winegis.basemap')) localStorage.setItem('winegis.basemap',base);}, basemap);
    await page.goto(`${base}/?debug&region=galicia&lang=${lang}`);
    const tag = width+'-'+lang+'-'+basemap;
    console.log('Galicia',tag);
    await overview(page,basemap);
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    await page.screenshot({path:`${out}/overview-${tag}.png`});
    await selectLabel(page,geography,'Val do Salnés');
    await verifyPick(page,geography,'Val do Salnés');
    await verifyNote(page,lang);
    await page.screenshot({path:`${out}/note-${tag}.png`});
    await page.locator('.place button.link',{hasText:'Rías Baixas'}).click();
    await page.getByRole('heading',{level:2,name:'Rías Baixas',exact:true}).waitFor();
    await verifyPick(page,boundary,'Rías Baixas');
    await verifyNote(page,lang);
    await page.locator('.place-close').click();
    await page.locator('.place').waitFor({state:'hidden'});
    if (mobile && lang==='en') {
      for (const region of ['Rioja','Galicia']) {
        await page.locator('.region-explore').click();
        await page.getByRole('radio',{name:region,exact:true}).click();
        const sheet = page.locator('.region-sheet');
        if (await sheet.isVisible()) await sheet.getByRole('button',{name:'Close',exact:true}).click();
        await page.waitForFunction(region=>{
          const m=window.__map;
          return !m.isMoving() && (region==='Rioja' ? m.getCenter().lng > -4 : m.getCenter().lng < -7);
        },region);
      }
      await overview(page,basemap);
      await page.screenshot({path:`${out}/nav.png`});
    }
    if (!mobile && lang==='en') {
      await selectLabel(page,boundary,'Ribeira Sacra');
      await verifyNote(page,lang);
      await page.locator('.place-close').click();
      await selectLabel(page,geography,'Amandi');
      assert.equal(await page.locator('.place .expert-note').count(),0);
      await page.locator('.place-close').click();
      const camera = await page.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()}));
      const rioja = page.getByRole('radio',{name:'Rioja',exact:true});
      await rioja.click();
      await page.waitForFunction(()=>!window.__map.isMoving() && window.__map.getCenter().lng > -4);
      await page.evaluate(camera=>window.__map.jumpTo(camera),camera);
      await overview(page,basemap);
      assert.equal(await rioja.getAttribute('aria-checked'),'true');
      await page.locator('input[type=search]').fill('val do salnes');
      await page.getByRole('option',{name:/Val do Salnés/}).click();
      await verifyNote(page,lang);
      await page.waitForFunction(()=>window.__map.getZoom()>10 && !window.__map.isMoving());
      await page.locator('.place-close').click();
      assert.equal(await page.getByRole('radio',{name:'Galicia',exact:true}).getAttribute('aria-checked'),'true');
      await page.evaluate(()=>window.__map.jumpTo({center:[-7.5,42.42],zoom:11.5}));
      await page.waitForFunction(()=>window.__map.isSourceLoaded('spain-base'),null,{timeout:90000});
      await page.locator('.terrain-ctrl button').click();
      await page.waitForFunction(()=>{
        const m=window.__map;
        return m.getPitch()>0 && !m.isMoving() && m.getStyle().sources.terrain?.tiles[0].includes('galicia-terrain') &&
          m.isSourceLoaded('terrain') && m.queryTerrainElevation([-7.5,42.42])>0;
      },null,{timeout:90000});
      await page.screenshot({path:`${out}/terrain.png`});
    }
    await page.reload();
    await overview(page,basemap);
    assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),basemap);
    assert.equal(await page.evaluate(()=>!!window.__map.getSource('world-imagery')),basemap==='satellite');
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS: 5 DOs, 10 subzones, selection, sources, search, navigation, terrain and reload');
} finally { await browser.close(); }

// From the repo root: CHROME=... node web/scripts/galicia.mjs http://127.0.0.1:8090
import { selectRegion } from './region-navigation.mjs';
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
      m.isSourceLoaded(basemap === 'atlas' ? 'openfreemap' : 'world-imagery') &&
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
  // The legend follows shortly after the camera stops.
  await page.waitForFunction(names => names.every(name => document.querySelector('.legends')?.textContent.includes(name)), dos);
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

const credit = 'Simone Popov & Ben Baranowski · Galicia V.2 (Between 2 Worlds)';
const script = {ko:/[가-힣]/,ja:/[ぁ-ん]/,en:/[a-z]/};
const picks = (await (await fetch(base+'/api/producers')).json()).filter(p=>p.region==='galicia');
assert.equal(picks.length,57);
assert.equal(new Set(picks.map(p=>p.id)).size,57);
assert.equal(new Set(picks.map(p=>String(p.lonlat))).size,57);
assert.ok(picks.every(p=>p.lonlat?.[0] < -6 && p.lonlat[1] > 41 && p.wines===0));
const stops = await (await fetch(base+'/api/tour?region=galicia')).json();
assert.equal(stops.length,20);

async function verifyCredit(link) {
  assert.equal(await link.getAttribute('href'),'https://b2w.wine');
  assert.equal(await link.innerText(),credit);
}

async function verifyRules(page, lang, tag) {
  const guide = page.locator('.place .label-guide');
  assert.equal(await guide.count(),1);
  const label = {ko:'라벨 읽기',en:'Read wine labels',ja:'ワインラベルを読む'}[lang];
  assert.equal(await guide.locator('summary').innerText(), label+' · Rías Baixas');
  await guide.locator('summary').click();
  assert.equal(await guide.locator('dd').count(),8);
  assert.match(await guide.locator('dd p').first().innerText(),/100%/);
  assert.match(await guide.locator('dd p').first().innerText(),script[lang]);
  const link = guide.locator('dd a').first();
  assert.match(await link.innerText(),/2024-07/);
  assert.match(await link.getAttribute('href'), /^https:\/\/agacal\.xunta\.gal\/.+\.pdf#page=6$/);
  await link.scrollIntoViewIfNeeded();
  await page.screenshot({path:`${out}/labels-${tag}.png`});
}

async function clickAt(page, center, zoom, layer, name) {
  await page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom}),{center,zoom});
  await page.waitForFunction(({layer,name}) => {
    const m=window.__map;
    return m.loaded() && !m.isMoving() && m.getLayer(layer) &&
      m.queryRenderedFeatures(m.project(m.getCenter()),{layers:[layer]}).some(f=>f.properties.name===name);
  },{layer,name},{timeout:90000});
  const {x,y} = await page.evaluate(()=>{
    const m=window.__map, p=m.project(m.getCenter());
    if(document.elementFromPoint(p.x,p.y)!==m.getCanvas()) throw Error('Map centre obscured');
    return {x:p.x,y:p.y};
  });
  await page.mouse.click(x,y);
  await page.getByRole('heading',{level:2,name,exact:true}).waitFor();
}

async function stageTwo(page, mobile, lang, tag) {
  const camera=await page.evaluate(()=>({center:window.__map.getCenter().toArray(),zoom:window.__map.getZoom()}));
  const chip=page.locator('.terroir-chip');
  const toggle=async enabled=>{
    if(mobile) await page.locator('.region-explore').click();
    assert.equal(await chip.getAttribute('aria-pressed'),String(!enabled));
    assert.equal(await chip.innerText(),{ko:'테루아 · 강과 전망 지점',en:'Terroir · Rivers and views',ja:'テロワール · 川と展望地点'}[lang]);
    await chip.click();
    await page.waitForFunction(on=>{
      const m=window.__map;
      return m.loaded() && !!m.getSource('galicia-terroir')===on;
    },enabled,{timeout:60000});
  };
  if (mobile) await page.locator('.region-explore').click();
  await page.getByRole('button',{name:{en:'Region information',ko:'산지 정보',ja:'地域情報'}[lang],exact:true}).click();
  const guides=page.locator('.place details.label-guide');
  await guides.first().waitFor();
  assert.equal(await guides.count(),3);
  for (const [i,term,edition] of [[1,'Crianza · Reserva · Gran Reserva','2024-10'],[2,'Garda','2025-01']]) {
    const g=guides.nth(i);
    await g.locator('summary').click();
    assert.ok((await g.locator('dt').allInnerTexts()).includes(term));
    for (const a of await g.locator('dd a').all()) {
      assert.ok((await a.innerText()).includes(edition));
      assert.match(await a.getAttribute('href'),/^https:\/\/agacal\.xunta\.gal\/.+\.pdf#page=\d+$/);
    }
  }
  await page.locator('.place-close').click();
  await toggle(true);
  for (const [suffix,count] of [['river',7],['view',8]]) {
    const names=await page.evaluate(s=>window.__map.queryRenderedFeatures({layers:['galicia-terroir-'+s]}).map(f=>f.properties.name),suffix);
    assert.equal(new Set(names).size,count,suffix+' '+names);
  }
  const legend=page.locator('.legends .legend').filter({hasText:{ko:'전망 지점',en:'Viewpoint',ja:'展望地点'}[lang]});
  await legend.waitFor({state:'attached'});
  await page.screenshot({path:`${out}/terroir-${tag}.png`});
  await selectLabel(page,geography,'Chantada');
  await page.locator('.place-close').click();
  for(const [center,layer,name] of [
    [[-8.861864,42.496352],'view','Porto de O Grove'],
    [[-8.699577,42.564955],'river-hit','Río Umia'],
  ]) {
    await clickAt(page,center,11.5,'galicia-terroir-'+layer,name);
    const card=page.locator('.place .terroir-note');
    assert.match(await card.locator('p').innerText(),script[lang]);
    await verifyCredit(card.locator('a'));
    await page.waitForFunction(()=>!window.__map.isMoving() && window.__map.loaded(),null,{timeout:90000});
    if(layer==='view') await page.screenshot({path:`${out}/view-${tag}.png`});
    await page.locator('.place-close').click();
  }
  await toggle(false);
  const winery = picks.find(p=>p.name==='Bodegas Martín Códax');
  assert.ok(winery);
  await clickAt(page,winery.lonlat,14,'domaine-dot',winery.name);
  const pins=await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).map(f=>f.properties.id));
  assert.ok(pins.includes(winery.id) && pins.every(id=>picks.some(p=>p.id===id)));
  assert.ok(new Set(pins).size<=57);
  const expert=page.locator('.place .expert-pick');
  assert.equal(await expert.locator('h3').innerText(),"Simone's picks · "+{ko:'전문가 선정',en:'Expert selection',ja:'専門家のセレクション'}[lang]);
  await verifyCredit(expert.locator('a'));
  assert.match(await page.locator('.place .place-sub').innerText(),/Cambados · Rías Baixas DO/);
  assert.equal(await page.locator('.place .cuvees,.place [data-testid=producer-onward]').count(),0);
  assert.match(await page.locator('.place .sources').innerText(),/CC-BY 4.0 IGN España/);
  await page.screenshot({path:`${out}/producer-${tag}.png`});
  await page.locator('.place-close').click();
  if(mobile) await page.locator('.search-menu').click();
  const opener=page.locator('.story-chip');
  assert.equal(await opener.innerText(),{en:'Expert tour',ko:'전문가 투어',ja:'専門家ツアー'}[lang]);
  await opener.click();
  const tour=page.locator('.tour-card');
  const nav=tour.locator('.story-nav button');
  for(const [i,button] of [[0,null],[1,1],[0,0]]) {
    if(button!==null) await nav.nth(button).click();
    const s=stops[i];
    assert.equal(await tour.locator('h4').innerText(),(i+1)+' / 20 · '+s.title[lang]);
    assert.equal(await tour.locator('.story').innerText(),s.text[lang]);
    await verifyCredit(tour.locator('a[href="https://b2w.wine"]'));
    assert.equal(await nav.nth(0).isDisabled(),i===0);
    await page.waitForFunction(({longitude,latitude})=>{
      const m=window.__map, c=m.getCenter();
      return !m.isMoving() && m.loaded() && Math.abs(c.lng-longitude)<1e-5 && Math.abs(c.lat-latitude)<1e-5 && Math.abs(m.getBearing())<1e-5;
    },s.look_at,{timeout:60000});
    if(i===1) {
      const visible=await page.evaluate(()=>{
        const m=window.__map;
        return m.queryRenderedFeatures({layers:['galicia-boundary-label']}).map(f=>f.properties.name);
      });
      assert.ok(visible.includes('Rías Baixas'),'Rías Baixas must fit with the heading locked');
      await page.screenshot({path:`${out}/tour-${tag}.png`});
    }
  }
  await tour.locator('.place-close').click();
  await tour.waitFor({state:'hidden'});
  await page.evaluate(camera=>window.__map.jumpTo(camera),camera);
  console.log('Stage 2 PASS',tag);
}

const browser = await launch();
try {
  for (const width of [1440,390]) for (const lang of ['en','ko','ja']) {
    const mobile = width < 600;
    const basemap = lang === (mobile?'ko':'ja') ? 'atlas' : 'satellite';
    const page = await browser.newPage({viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('response', response=>{
      const path = new URL(response.url()).pathname;
      if (response.status()>=400 && (path.startsWith('/data/galicia-'))) {
        errors.push(path+' '+response.status());
      }
    });
    await page.addInitScript(base=>{if (!localStorage.getItem('winegis.basemap')) localStorage.setItem('winegis.basemap',base);}, basemap);
    await page.goto(`${base}/?debug&region=galicia&lang=${lang}`);
    const tag = width+'-'+lang+'-'+basemap;
    console.log('Galicia',tag);
    await overview(page,basemap);
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    await page.waitForFunction(ids=>{
      const m=window.__map;
      const visible=new Set(m.queryRenderedFeatures({layers:['domaine-dot']}).map(f=>f.properties.id));
      return visible.size===ids.length && ids.every(id=>visible.has(id));
    },picks.map(p=>p.id));
    assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['domaine-label']}).length),0);
    await page.screenshot({path:`${out}/overview-${tag}.png`});
    await selectLabel(page,geography,'Val do Salnés');
    await verifyPick(page,geography,'Val do Salnés');
    await verifyNote(page,lang);
    await page.screenshot({path:`${out}/note-${tag}.png`});
    await page.locator('.place button.link',{hasText:'Rías Baixas'}).click();
    await page.getByRole('heading',{level:2,name:'Rías Baixas',exact:true}).waitFor();
    await verifyPick(page,boundary,'Rías Baixas');
    await verifyNote(page,lang);
    await verifyRules(page,lang,tag);
    await page.locator('.place-close').click();
    await page.locator('.place').waitFor({state:'hidden'});
    await stageTwo(page,mobile,lang,tag);
    await overview(page,basemap);
    if (mobile && lang==='en') {
      for (const region of ['Rioja','Galicia']) {
        await selectRegion(page, region, true);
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
      await page.waitForFunction(()=>window.__map.isSourceLoaded(window.__basemap()==='satellite'?'world-imagery':'openfreemap'),null,{timeout:90000});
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
    assert.equal(await page.evaluate(()=>window.__basemap()==='satellite'),basemap==='satellite');
    const isolated=picks.find(p=>p.name==='Adegas Castrobrey');
    assert.ok(isolated);
    await clickAt(page,isolated.lonlat,8,'domaine-dot',isolated.name);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS: 5 DOs, 10 subzones, selection, sources, search, navigation, terrain and reload');
} finally { await browser.close(); }

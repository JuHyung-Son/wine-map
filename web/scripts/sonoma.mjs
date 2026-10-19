import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:18093';
const b=await launch(), p=await b.newPage({viewport:{width:1440,height:1000}});
const errors=[];p.on('pageerror',e=>errors.push(e.message));
try {
 const avas=await (await p.request.get(base+'/api/avas')).json();
 assert.equal(avas.entries.filter(e=>e.region==='sonoma'||e.regions?.includes('sonoma')).length,19);
 assert.equal(avas.entries.filter(e=>e.id==='ava-9-32').length,1);
 assert.ok(avas.terrain_regions.sonoma);
 await p.goto(base+'/?debug&lang=ko');
 await p.getByRole('radio',{name:'소노마',exact:true}).click();
 await p.waitForFunction(()=>window.__map?.isStyleLoaded()&&window.__map.getLayer('vineyard-label'));

 await p.locator('.terrain-ctrl button').click();
 await p.waitForFunction(()=>window.__map.getTerrain()&&window.__map.getPitch()>30);
 await p.evaluate(()=>window.__map.jumpTo({center:[-122.95,38.6],zoom:12,pitch:60}));
 await p.waitForFunction(()=>window.__map.areTilesLoaded());
 const elevation=await p.evaluate(()=>window.__map.queryTerrainElevation([-122.95,38.6]));
 assert.ok(Number.isFinite(elevation)&&elevation>0,'real Sonoma elevation');
 await p.screenshot({path:'.tmp/shots/sonoma-terrain.png'});
 await p.locator('.terrain-ctrl button').click();
 await p.waitForFunction(()=>!window.__map.getTerrain());
 const data=await (await p.request.get(base+'/api/us-vineyards/sonoma')).json();
 const labels=data.features.filter(f=>f.geometry.type==='Point');
 assert.equal(labels.length,27);assert.equal(new Set(labels.map(f=>f.properties.name)).size,27);
 const chosen=labels.find(f=>f.properties.name==='Sweetwater Vineyard');assert.ok(chosen);
 await p.evaluate(center=>window.__map.jumpTo({center,zoom:16,pitch:0}),chosen.geometry.coordinates);
 await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-label']}).length>0);
 assert.equal(await p.evaluate(()=>window.__map.queryRenderedFeatures({layers:['vineyard-label']}).filter(f=>f.properties.name==='Sweetwater Vineyard').length),1);
 await p.screenshot({path:'.tmp/shots/sonoma-vineyard-names.png'});
 for(const query of ['키슬러','마르티넬리','리지','Sweetwater','River Block']) {
  const {results}=await(await p.request.get(base+'/api/search?q='+encodeURIComponent(query)+'&limit=30')).json();
  assert.ok(results.some(r=>r.type==='vineyard'),query);
 }
 await p.getByRole('button',{name:'English',exact:true}).click();
 await p.getByRole('radio',{name:'Sonoma',exact:true}).waitFor();
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 console.log('PASS: Sonoma 19 AVAs, shared Carneros, 3D elevation/2D return, 27 unique vineyard/block labels, multi-producer KO search, EN, mobile');
}finally{await b.close();}

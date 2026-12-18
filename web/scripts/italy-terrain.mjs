// Compare the archive against the four original TINITALY centre tiles and render in 3D.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const originals=process.argv[3]??'.data/build/italy-terrain';
const out='.tmp/shots/italy-terrain';mkdirSync(out,{recursive:true});
const browser=await launch(),errors=[],results=[];
const terrainSources=new Set();
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.url().includes('/tiles/italy-terrain/')&&r.status()===200&&r.headers()['content-type']==='image/png')terrainSources.add(r.url());});
 await page.goto(`${base}/?debug&lang=ko`);
 await page.waitForFunction(()=>!!window.__map);
 for(const [name,center] of [['바롤로',[7.96,44.61]],['바르바레스코',[8.08,44.70]],['키안티 클라시코',[11.35,43.52]],['에트나',[15.04,37.80]]]) {
  terrainSources.clear();
  if(await page.evaluate(()=>!!window.__map.getTerrain())){
   await page.locator('.terrain-ctrl button').click();
   await page.waitForFunction(()=>!window.__map.getTerrain()&&!window.__map.isMoving());
  }
  await page.getByRole('radio',{name,exact:true}).click();
  await page.waitForFunction(()=>!window.__map.isMoving()&&!window.__map.getTerrain());
  await page.evaluate(center=>window.__map.jumpTo({center,zoom:13}),center);
  const z=13,n=2**z,x=Math.floor((center[0]+180)/360*n),rad=center[1]*Math.PI/180,y=Math.floor((1-Math.asinh(Math.tan(rad))/Math.PI)/2*n);
  const tile=await page.request.get(`${base}/tiles/italy-terrain/${z}/${x}/${y}`,{maxRedirects:0});
  assert.equal(tile.status(),200,`${name}: centre must use the local 10 m raster, not context`);
  assert.deepEqual(await tile.body(),readFileSync(`${originals}/${z}/${x}/${y}.png`),`${name}: centre differs from TINITALY`);
  assert.equal(tile.headers()['content-type'],'image/png');
  assert.equal(await page.locator('.terrain-ctrl button').isDisabled(),false);
  await page.locator('.terrain-ctrl button').click();
  await page.waitForFunction(()=>{
   const m=window.__map;return m.getTerrain()&&m.areTilesLoaded()&&!m.isMoving()&&Number.isFinite(m.queryTerrainElevation(m.getCenter()));
  },null,{timeout:90000});
  const r=await page.evaluate(()=>{
   const m=window.__map,c=m.getCenter(),s=m.getStyle().sources.terrain;
   return {source:s.tiles[0],pitch:m.getPitch(),elevations:[[c.lng-.01,c.lat],[c.lng,c.lat],[c.lng+.01,c.lat]].map(p=>m.queryTerrainElevation(p))};
  });
  assert.match(r.source,/\/tiles\/italy-terrain\//);assert.ok(r.pitch>0);
  assert.ok(r.elevations.every(x=>Number.isFinite(x)&&x>0));
  assert.ok(Math.max(...r.elevations)-Math.min(...r.elevations)>1,`${name} is flat`);
  assert.equal(await page.locator('.profile-ctrl button').isVisible(),false);
  assert.ok(terrainSources.size>0,`${name}: renderer never received a local terrain tile`);
  const credits=page.locator('.maplibregl-ctrl-attrib-button');
  if(await credits.isVisible())await credits.click();
  assert.match(await page.locator('.maplibregl-ctrl-attrib').innerText(),/TINITALY/);
  if(await credits.isVisible())await credits.click();
  results.push({name,...r});
  await page.screenshot({path:`${out}/${results.length}.png`});
 }
 // The overview is also local.
 const context=await page.request.get(`${base}/tiles/italy-terrain/5/16/11`,{maxRedirects:0});
 assert.equal(context.status(),200);assert.equal(context.headers()['content-type'],'image/png');
 // Resize the same current Etna scene; actual terrain stays loaded on a mobile layout.
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>window.__map.areTilesLoaded()&&!window.__map.isMoving());
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:`${out}/mobile.png`});
 await page.locator('.terrain-ctrl button').click();
 await page.waitForFunction(()=>!window.__map.getTerrain());
 await page.locator('.terrain-ctrl button').click();
 await page.waitForFunction(()=>!!window.__map.getTerrain()&&window.__map.areTilesLoaded());
 await page.reload();await page.waitForFunction(()=>!!window.__map&&window.__map.isStyleLoaded());
 assert.ok(await page.locator('.maplibregl-canvas').isVisible());
 assert.deepEqual(errors,[]);
 writeFileSync(`${out}/results.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
} finally {await browser.close();}

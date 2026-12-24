// Imagery comes from the Esri CDN alone; every other tile from our origin, the tile host, OpenFreeMap or, for Atlas relief, AWS Terrain Tiles.
import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8101';
const browser=await launch();
try {
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const external=[];
 page.on('request',r=>{
  if (/nationalmap|geoserveis|ign\.es|geopf|linz|regione/.test(new URL(r.url()).hostname) || new URL(r.url()).pathname.startsWith('/ign/')) external.push(r.url());
 });
 for(const [name,lon,lat] of [['bordeaux',-.58,44.85],['priorat',.775,41.195],['ribera',-3.8,41.65],['napa',-122.3,38.5]]){
  await page.goto(base+'/?debug&lang=ko&view='+[lon,lat,12,0,0].join(','));
  await page.waitForFunction(()=>!!window.__map,{},{timeout:120000});
  await page.evaluate(([lon,lat])=>window.__map.jumpTo({center:[lon,lat],zoom:12}),[lon,lat]);
  await page.waitForFunction(()=>window.__map.loaded()&&window.__map.areTilesLoaded(),{},{timeout:120000});
  const center=await page.evaluate(()=>window.__map.getCenter().toArray());
  assert.ok(Math.abs(center[0]-lon)<.001 && Math.abs(center[1]-lat)<.001,name+' wrong camera');
  const sources=await page.evaluate(()=>window.__map.getStyle().sources);
  assert.equal(await page.evaluate(()=>window.__basemap()),'satellite',name+' missing imagery');
  for(const s of Object.values(sources))for(const tile of s.tiles??[]) assert.ok(!/^https?:/.test(tile)||[new URL(base).host,'server.arcgisonline.com','s3.amazonaws.com','tiles.winegis.com'].includes(new URL(tile).host),name+': '+tile);
  await page.screenshot({path:`../.tmp/shots/cache-${name}.png`});
  console.log(name,'map sources verified');
 }
 assert.deepEqual(external,[]);
}finally{await browser.close()}
